import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/client.ts';
import { attachOptionalUser, type AuthRequest } from '../middleware/auth.ts';
import { getPublicCache, setPublicCache } from '../services/cache.service.ts';
import { getStoredAvatarByKey } from '../services/storage.service.ts';

export const publicRouter = Router();

function parseJsonSafe<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

publicRouter.get('/avatars/:storageKey', async (req, res) => {
  try {
    const key = String(req.params.storageKey || '').trim();
    const avatar = await getStoredAvatarByKey(key);
    if (!avatar) {
      return res.status(404).send('Not found');
    }
    res.setHeader('Content-Type', avatar.mimeType);
    res.setHeader('Content-Length', String(avatar.imageData.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(avatar.imageData);
  } catch (error) {
    console.error('Avatar serve error:', error);
    return res.status(500).send('Unable to load image');
  }
});

publicRouter.get('/site-config', async (_req, res) => {
  try {
    const cached = getPublicCache<any>('site-config');
    if (cached) return res.json(cached);

    const [settings, footer, navItems] = await Promise.all([
      db.queryOne<any>('SELECT * FROM website_settings ORDER BY id ASC LIMIT 1'),
      db.queryOne<any>('SELECT * FROM footer_settings ORDER BY id ASC LIMIT 1'),
      db.query<any>(
        'SELECT * FROM navigation_items WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC'
      ),
    ]);

    const payload = {
      settings: settings
        ? {
            id: Number(settings.id),
            siteName: settings.site_name,
            tagline: settings.tagline,
            logoUrl: settings.logo_url,
            faviconUrl: settings.favicon_url,
            contactEmail: settings.contact_email,
            contactPhone: settings.contact_phone,
            social: parseJsonSafe(settings.social_json, []),
            defaultMetaTitle: settings.default_meta_title,
            defaultMetaDescription: settings.default_meta_description,
          }
        : null,
      footer: footer
        ? {
            id: Number(footer.id),
            description: footer.description,
            links: parseJsonSafe(footer.links_json, []),
            contactEmail: footer.contact_email,
            contactPhone: footer.contact_phone,
            contactAddress: footer.contact_address,
            social: parseJsonSafe(footer.social_json, []),
            copyrightText: footer.copyright_text,
            isVisible: Boolean(footer.is_visible),
          }
        : null,
      navigation: navItems.map((n) => ({
        id: Number(n.id),
        label: n.label,
        url: n.url,
        parentId: n.parent_id ? Number(n.parent_id) : null,
        sortOrder: Number(n.sort_order),
        isEnabled: Boolean(n.is_enabled),
      })),
    };

    setPublicCache('site-config', payload);
    return res.json(payload);
  } catch (error) {
    console.error('Site config fetch error:', error);
    return res.status(500).json({ error: 'Unable to load website configuration.' });
  }
});

publicRouter.get('/pages/:slug', async (req: AuthRequest, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const isPreviewReq = req.query.preview === '1';

    let allowPreview = false;
    if (isPreviewReq) {
      await attachOptionalUser(req);
      if (
        req.user &&
        (req.user.role === 'SUPER_ADMIN' ||
          (req.user.role === 'ADMIN' && req.user.permissions.includes('cms.manage')))
      ) {
        allowPreview = true;
      }
    }

    const cacheKey = `page:${slug}`;
    if (!allowPreview) {
      const cached = getPublicCache<any>(cacheKey);
      if (cached) return res.json(cached);
    }

    const page = await db.queryOne<any>(
      allowPreview
        ? 'SELECT * FROM cms_pages WHERE slug = ?'
        : "SELECT * FROM cms_pages WHERE slug = ? AND status = 'PUBLISHED'",
      [slug]
    );

    if (!page) {
      return res.status(404).json({ error: 'Page not found.' });
    }

    const sections = await db.query<any>(
      allowPreview
        ? 'SELECT * FROM cms_sections WHERE page_id = ? ORDER BY sort_order ASC, id ASC'
        : "SELECT * FROM cms_sections WHERE page_id = ? AND is_visible = 1 AND status = 'PUBLISHED' ORDER BY sort_order ASC, id ASC",
      [page.id]
    );

    const payload = {
      id: Number(page.id),
      title: page.title,
      slug: page.slug,
      metaTitle: page.meta_title,
      metaDescription: page.meta_description,
      status: page.status,
      publishedAt: page.published_at,
      isPreview: allowPreview,
      sections: sections.map((s) => ({
        id: Number(s.id),
        pageId: Number(s.page_id),
        sectionKey: s.section_key,
        sectionType: s.section_type,
        title: s.title,
        sortOrder: Number(s.sort_order),
        isVisible: Boolean(s.is_visible),
        status: s.status,
        content: allowPreview
          ? parseJsonSafe(s.draft_content_json, {})
          : parseJsonSafe(s.published_content_json || s.draft_content_json, {}),
      })),
    };

    if (!allowPreview) {
      setPublicCache(cacheKey, payload);
    }
    return res.json(payload);
  } catch (error) {
    console.error('CMS page fetch error:', error);
    return res.status(500).json({ error: 'Unable to load page content.' });
  }
});

publicRouter.get('/destinations', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const division = String(req.query.division || '').trim();
    const featured = req.query.featured === '1';
    const popular = req.query.popular === '1';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 24)));
    const offset = (page - 1) * limit;

    const where: string[] = ["status = 'PUBLISHED'"];
    const params: any[] = [];

    if (search) {
      where.push('(LOWER(name) LIKE ? OR LOWER(short_description) LIKE ? OR LOWER(division) LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (division && division !== 'ALL') {
      where.push('division = ?');
      params.push(division);
    }
    if (featured) where.push('is_featured = 1');
    if (popular) where.push('is_popular = 1');

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) as total FROM destinations ${whereSql}`,
      params
    );
    const rows = await db.query<any>(
      `SELECT d.*,
        (SELECT COUNT(*) FROM hotels h WHERE h.destination_id = d.id AND h.is_active = 1) as hotel_count,
        (SELECT COUNT(*) FROM transport_options t WHERE t.destination_id = d.id AND t.is_active = 1) as transport_count
       FROM destinations d
       ${whereSql}
       ORDER BY d.is_featured DESC, d.is_popular DESC, d.name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      items: rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        slug: r.slug,
        division: r.division,
        shortDescription: r.short_description,
        description: r.description,
        locationInfo: r.location_info,
        imageUrl: r.image_url,
        gallery: parseJsonSafe(r.gallery_json, []),
        isFeatured: Boolean(r.is_featured),
        isPopular: Boolean(r.is_popular),
        status: r.status,
        hotelCount: Number(r.hotel_count || 0),
        transportCount: Number(r.transport_count || 0),
      })),
      total: Number(countRow?.total || 0),
      page,
      limit,
    });
  } catch (error) {
    console.error('Destinations fetch error:', error);
    return res.status(500).json({ error: 'Unable to load destinations.' });
  }
});

publicRouter.get('/destinations/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const row = await db.queryOne<any>(
      "SELECT * FROM destinations WHERE slug = ? AND status = 'PUBLISHED'",
      [slug]
    );
    if (!row) {
      return res.status(404).json({ error: 'Destination not found.' });
    }

    const [hotels, rooms, transports] = await Promise.all([
      db.query<any>(
        'SELECT * FROM hotels WHERE destination_id = ? AND is_active = 1 ORDER BY name ASC',
        [row.id]
      ),
      db.query<any>(
        `SELECT r.* FROM room_types r
         INNER JOIN hotels h ON h.id = r.hotel_id
         WHERE h.destination_id = ? AND r.is_active = 1
         ORDER BY r.price_per_night ASC`,
        [row.id]
      ),
      db.query<any>(
        `SELECT t.*, c.name as company_name, c.logo_url as company_logo_url
         FROM transport_options t
         INNER JOIN transport_companies c ON c.id = t.company_id
         WHERE t.destination_id = ? AND t.is_active = 1 AND c.is_active = 1
         ORDER BY t.estimated_price ASC`,
        [row.id]
      ),
    ]);

    const roomsByHotel = new Map<number, any[]>();
    for (const r of rooms) {
      const hid = Number(r.hotel_id);
      if (!roomsByHotel.has(hid)) roomsByHotel.set(hid, []);
      roomsByHotel.get(hid)!.push({
        id: Number(r.id),
        hotelId: hid,
        name: r.name,
        bedsPerRoom: Number(r.beds_per_room),
        maxGuests: Number(r.max_guests),
        pricePerNight: Number(r.price_per_night),
        description: r.description,
        isActive: Boolean(r.is_active),
      });
    }

    return res.json({
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      division: row.division,
      shortDescription: row.short_description,
      description: row.description,
      locationInfo: row.location_info,
      imageUrl: row.image_url,
      gallery: parseJsonSafe(row.gallery_json, []),
      isFeatured: Boolean(row.is_featured),
      isPopular: Boolean(row.is_popular),
      status: row.status,
      hotels: hotels.map((h) => ({
        id: Number(h.id),
        destinationId: Number(h.destination_id),
        name: h.name,
        locationInfo: h.location_info,
        description: h.description,
        imageUrl: h.image_url,
        ratingLabel: h.rating_label,
        isActive: Boolean(h.is_active),
        roomTypes: roomsByHotel.get(Number(h.id)) || [],
      })),
      transports: transports.map((t) => ({
        id: Number(t.id),
        companyId: Number(t.company_id),
        companyName: t.company_name,
        companyLogoUrl: t.company_logo_url,
        sourceCity: t.source_city,
        destinationId: Number(t.destination_id),
        category: t.category,
        routeName: t.route_name,
        estimatedPrice: Number(t.estimated_price),
        durationText: t.duration_text,
        description: t.description,
        isActive: Boolean(t.is_active),
      })),
    });
  } catch (error) {
    console.error('Destination details fetch error:', error);
    return res.status(500).json({ error: 'Unable to load destination details.' });
  }
});

publicRouter.get('/transport', async (req, res) => {
  try {
    const sourceCity = String(req.query.sourceCity || '').trim();
    const destinationId = Number(req.query.destinationId || 0);
    const category = String(req.query.category || '').trim().toUpperCase();
    const sort = String(req.query.sort || 'price_asc');

    const where: string[] = ['t.is_active = 1', 'c.is_active = 1'];
    const params: any[] = [];

    if (sourceCity) {
      where.push('LOWER(t.source_city) = LOWER(?)');
      params.push(sourceCity);
    }
    if (destinationId > 0) {
      where.push('t.destination_id = ?');
      params.push(destinationId);
    }
    if (category === 'BUS' || category === 'TRAIN' || category === 'AIRPLANE') {
      where.push('t.category = ?');
      params.push(category);
    }

    const orderBy =
      sort === 'price_desc' ? 't.estimated_price DESC' : 't.estimated_price ASC';

    const rows = await db.query<any>(
      `SELECT t.*, c.name as company_name, c.logo_url as company_logo_url, d.name as destination_name
       FROM transport_options t
       INNER JOIN transport_companies c ON c.id = t.company_id
       INNER JOIN destinations d ON d.id = t.destination_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`,
      params
    );

    const sources = await db.query<{ source_city: string }>(
      'SELECT DISTINCT source_city FROM transport_options WHERE is_active = 1 ORDER BY source_city ASC'
    );

    return res.json({
      items: rows.map((t) => ({
        id: Number(t.id),
        companyId: Number(t.company_id),
        companyName: t.company_name,
        companyLogoUrl: t.company_logo_url,
        sourceCity: t.source_city,
        destinationId: Number(t.destination_id),
        destinationName: t.destination_name,
        category: t.category,
        routeName: t.route_name,
        estimatedPrice: Number(t.estimated_price),
        durationText: t.duration_text,
        description: t.description,
        isActive: Boolean(t.is_active),
      })),
      availableSources: sources.map((s) => s.source_city),
    });
  } catch (error) {
    console.error('Transport fetch error:', error);
    return res.status(500).json({ error: 'Unable to load sample transport options.' });
  }
});

publicRouter.get('/hotels', async (req, res) => {
  try {
    const destinationId = Number(req.query.destinationId || 0);
    const where = ['h.is_active = 1'];
    const params: any[] = [];
    if (destinationId > 0) {
      where.push('h.destination_id = ?');
      params.push(destinationId);
    }

    const hotels = await db.query<any>(
      `SELECT h.*, d.name as destination_name
       FROM hotels h
       INNER JOIN destinations d ON d.id = h.destination_id
       WHERE ${where.join(' AND ')}
       ORDER BY h.name ASC`,
      params
    );

    const hotelIds = hotels.map((h) => Number(h.id));
    const roomsByHotel = new Map<number, any[]>();
    if (hotelIds.length > 0) {
      const placeholders = hotelIds.map(() => '?').join(',');
      const rooms = await db.query<any>(
        `SELECT * FROM room_types WHERE hotel_id IN (${placeholders}) AND is_active = 1 ORDER BY price_per_night ASC`,
        hotelIds
      );
      for (const r of rooms) {
        const hid = Number(r.hotel_id);
        if (!roomsByHotel.has(hid)) roomsByHotel.set(hid, []);
        roomsByHotel.get(hid)!.push({
          id: Number(r.id),
          hotelId: hid,
          name: r.name,
          bedsPerRoom: Number(r.beds_per_room),
          maxGuests: Number(r.max_guests),
          pricePerNight: Number(r.price_per_night),
          description: r.description,
          isActive: Boolean(r.is_active),
        });
      }
    }

    return res.json({
      items: hotels.map((h) => ({
        id: Number(h.id),
        destinationId: Number(h.destination_id),
        destinationName: h.destination_name,
        name: h.name,
        locationInfo: h.location_info,
        description: h.description,
        imageUrl: h.image_url,
        ratingLabel: h.rating_label,
        isActive: Boolean(h.is_active),
        roomTypes: roomsByHotel.get(Number(h.id)) || [],
      })),
    });
  } catch (error) {
    console.error('Hotels fetch error:', error);
    return res.status(500).json({ error: 'Unable to load sample hotels.' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(120),
  email: z.string().trim().email('Valid email address is required.').max(191),
  subject: z.string().trim().min(3, 'Subject is required.').max(180),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});

publicRouter.post('/contact', async (req, res) => {
  try {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact form data.' });
    }
    await db.execute(
      'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
      [parsed.data.name, parsed.data.email, parsed.data.subject, parsed.data.message]
    );
    return res.status(201).json({
      message: 'Thank you for contacting GhuriGo. Your message has been recorded.',
    });
  } catch (error) {
    console.error('Contact form error:', error);
    return res.status(500).json({ error: 'Unable to submit your message right now.' });
  }
});
