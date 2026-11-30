import bcrypt from 'bcryptjs';
import { ALL_ADMIN_PERMISSIONS } from '../../shared/types.ts';
import { db } from './client.ts';

export const SEED_IMAGES = {
  hero: '/src/assets/images/hero_bangladesh_travel_1795635933532.jpg',
  coxsBazar: '/src/assets/images/dest_coxs_bazar_1795635934610.jpg',
  sajek: '/src/assets/images/dest_sajek_valley_1795635935353.jpg',
  sylhet: '/src/assets/images/dest_sylhet_tea_1795635936500.jpg',
  sundarbans: '/src/assets/images/dest_sundarbans_1795635937386.jpg',
  saintMartin: '/src/assets/images/dest_saint_martin_1795635938518.jpg',
  bandarban: '/src/assets/images/dest_bandarban_1795635939410.jpg',
  hotel: '/src/assets/images/hotel_luxury_resort_1795635940237.jpg',
};

export async function seedDatabase(): Promise<void> {
  await db.init();

  // Optional environment-driven Super Admin bootstrap (never hardcoded)
  const envAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
  if (envAdminEmail && envAdminPassword && envAdminPassword.length >= 8) {
    const existing = await db.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [envAdminEmail]
    );
    if (!existing) {
      const passwordHash = await bcrypt.hash(envAdminPassword, 10);
      await db.execute(
        `INSERT INTO users (full_name, email, password_hash, role, permissions_json, email_verified, status)
         VALUES (?, ?, ?, 'SUPER_ADMIN', ?, 1, 'ACTIVE')`,
        ['Super Administrator', envAdminEmail, passwordHash, JSON.stringify([...ALL_ADMIN_PERMISSIONS])]
      );
    }
  }

  // 1. Seed 8 Initial Bangladesh Destinations
  const destCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM destinations');
  if (!destCount || Number(destCount.c) === 0) {
    const destinations = [
      {
        name: "Cox's Bazar",
        slug: 'coxs-bazar',
        division: 'Chattogram Division',
        shortDescription:
          'Home to the longest natural unbroken sea beach in the world, framed by Marine Drive, Himchari cliffs, and golden sunsets over the Bay of Bengal.',
        description:
          "Cox's Bazar stretches along 120 kilometers of sunlit shoreline on the southeastern coast of Bangladesh. Travelers visit for peaceful sunrise walks at Inani Beach, scenic coastal drives along Marine Drive toward Teknaf, and hillside panoramas from Himchari National Park. It supports direct domestic flights, luxury AC coach services, and intercity train routes from Dhaka.",
        locationInfo: "Cox's Bazar District, Chattogram Division, Bangladesh",
        imageUrl: SEED_IMAGES.coxsBazar,
        gallery: [SEED_IMAGES.coxsBazar, SEED_IMAGES.hotel],
        isFeatured: 1,
        isPopular: 1,
      },
      {
        name: 'Sylhet',
        slug: 'sylhet',
        division: 'Sylhet Division',
        shortDescription:
          'Lush terraced tea estates of Srimangal, emerald crystal waters of Lalakhal, Ratargul Swamp Forest, and the misty stone beds of Jaflong.',
        description:
          'Sylhet is Bangladesh’s emerald northeast heartland, celebrated for century-old tea gardens, rolling haor wetlands, and freshwater swamp forests. From morning mist across Malnicherra and Srimangal to boat excursions in Ratargul and Bichnakandi, Sylhet offers smooth rail, air, and highway connections from Dhaka and Chattogram.',
        locationInfo: 'Sylhet & Moulvibazar Districts, Sylhet Division, Bangladesh',
        imageUrl: SEED_IMAGES.sylhet,
        gallery: [SEED_IMAGES.sylhet, SEED_IMAGES.hero],
        isFeatured: 1,
        isPopular: 1,
      },
      {
        name: 'Sajek Valley',
        slug: 'sajek-valley',
        division: 'Chattogram Division',
        shortDescription:
          'Perched 1,800 feet above sea level in Rangamati, where morning cloud seas drift beneath timber cottages along the Konglak and Ruilui ridges.',
        description:
          'Known as the Queen of Hills, Sajek Valley sits near the Kasalong mountain range in Baghaichhari Upazila. Visitors journey through Khagrachhari to witness dramatic cloud blankets at dawn, vibrant local weaving heritage, and tranquil hilltop evenings overlooking forested valleys.',
        locationInfo: 'Baghaichhari Upazila, Rangamati Hill District, Bangladesh',
        imageUrl: SEED_IMAGES.sajek,
        gallery: [SEED_IMAGES.sajek, SEED_IMAGES.hotel],
        isFeatured: 1,
        isPopular: 1,
      },
      {
        name: 'Bandarban',
        slug: 'bandarban',
        division: 'Chattogram Division',
        shortDescription:
          'Dramatic highland peaks of Nilgiri and Nilachal, tranquil mountain waters of Boga Lake, and winding green valleys across the Chittagong Hill Tracts.',
        description:
          'Bandarban is Bangladesh’s premier highland destination, home to towering forested ridges, serene Buddhist temples such as Buddha Dhatu Jadi, the mirror-calm Sangu River, and cloud-kissed viewpoints at Nilgiri and Chimbuk Hill.',
        locationInfo: 'Bandarban Hill District, Chattogram Division, Bangladesh',
        imageUrl: SEED_IMAGES.bandarban,
        gallery: [SEED_IMAGES.bandarban, SEED_IMAGES.hotel],
        isFeatured: 1,
        isPopular: 1,
      },
      {
        name: 'Saint Martin',
        slug: 'saint-martin',
        division: 'Chattogram Division',
        shortDescription:
          "Bangladesh's sole coral island in the northeastern Bay of Bengal, famed for clear turquoise waters, coconut groves, and quiet Chera Dwip tides.",
        description:
          "Saint Martin's Island (Narikel Jinjira) lies at the southernmost tip of Bangladesh. Reachable via coastal transit to Teknaf or Cox's Bazar followed by seasonal ferry crossing, the island offers calm coral shoals, starry night skies, and unhurried beachfront stays.",
        locationInfo: "Teknaf Upazila, Cox's Bazar District, Bangladesh",
        imageUrl: SEED_IMAGES.saintMartin,
        gallery: [SEED_IMAGES.saintMartin, SEED_IMAGES.coxsBazar],
        isFeatured: 0,
        isPopular: 1,
      },
      {
        name: 'Sundarbans',
        slug: 'sundarbans',
        division: 'Khulna Division',
        shortDescription:
          'The largest tidal mangrove forest on Earth—a UNESCO World Heritage wilderness of serene creeks, spotted deer, and wooden river expeditions.',
        description:
          'Spanning the coastal delta of Khulna and Bagerhat, the Sundarbans is a living labyrinth of Sundari mangroves and reflective waterways. Guided domestic river journeys depart from Khulna and Mongla toward Karamjal, Harbaria, and Kotka sanctuaries.',
        locationInfo: 'Khulna & Bagerhat Districts, Khulna Division, Bangladesh',
        imageUrl: SEED_IMAGES.sundarbans,
        gallery: [SEED_IMAGES.sundarbans, SEED_IMAGES.hero],
        isFeatured: 0,
        isPopular: 1,
      },
      {
        name: 'Rangamati',
        slug: 'rangamati',
        division: 'Chattogram Division',
        shortDescription:
          'Expansive emerald waters of Kaptai Lake, iconic Hanging Bridge, Shuvolong waterfalls, and peaceful hillside lakefront retreats.',
        description:
          'Nestled around the serene expanse of Kaptai Lake, Rangamati blends tranquil boat cruising with rich indigenous textile traditions. Travelers enjoy lakeside sunsets, Rajban Vihara, and calm island views just a few hours east of Chattogram.',
        locationInfo: 'Rangamati Sadar, Chattogram Division, Bangladesh',
        imageUrl: SEED_IMAGES.sajek,
        gallery: [SEED_IMAGES.sajek, SEED_IMAGES.bandarban],
        isFeatured: 0,
        isPopular: 0,
      },
      {
        name: 'Kuakata',
        slug: 'kuakata',
        division: 'Barishal Division',
        shortDescription:
          'Known as Sagar Kannya—the rare southern sea beach where travelers can watch both sunrise and sunset over the Bay of Bengal.',
        description:
          'Located in Patuakhali District at the southern edge of Barishal Division, Kuakata features a wide 18-kilometer sandy shoreline bordered by Gangamati Reserve Forest and Fatrar Char mangrove sanctuary, now smoothly linked to Dhaka via the Padma Bridge.',
        locationInfo: 'Kalapara Upazila, Patuakhali District, Barishal Division, Bangladesh',
        imageUrl: SEED_IMAGES.coxsBazar,
        gallery: [SEED_IMAGES.coxsBazar, SEED_IMAGES.saintMartin],
        isFeatured: 0,
        isPopular: 0,
      },
    ];

    for (const d of destinations) {
      await db.execute(
        `INSERT INTO destinations (name, slug, division, short_description, description, location_info, image_url, gallery_json, is_featured, is_popular, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED')`,
        [
          d.name,
          d.slug,
          d.division,
          d.shortDescription,
          d.description,
          d.locationInfo,
          d.imageUrl,
          JSON.stringify(d.gallery),
          d.isFeatured,
          d.isPopular,
        ]
      );
    }
  }

  // Load destination map by slug
  const destRows = await db.query<{ id: number; slug: string; name: string }>(
    'SELECT id, slug, name FROM destinations'
  );
  const destBySlug = new Map(destRows.map((d) => [d.slug, d.id]));

  // 2. Seed Transport Companies & Sample Transport Options
  const compCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM transport_companies');
  if (!compCount || Number(compCount.c) === 0) {
    const companies: Array<{ name: string; category: 'BUS' | 'TRAIN' | 'AIRPLANE'; description: string }> = [
      { name: 'Green Line Paribahan', category: 'BUS', description: 'Sample AC business and double-decker domestic coach services.' },
      { name: 'Hanif Enterprise', category: 'BUS', description: 'Sample nationwide AC and Non-AC highway coach operator.' },
      { name: 'Shohagh Paribahan', category: 'BUS', description: 'Sample premium inter-district domestic coach carrier.' },
      { name: 'Bangladesh Railway', category: 'TRAIN', description: 'Sample intercity rail routes (Snigdha & Shovon Chair estimates).' },
      { name: 'Biman Bangladesh Airlines', category: 'AIRPLANE', description: 'Sample national domestic air carrier routes.' },
      { name: 'US-Bangla Airlines', category: 'AIRPLANE', description: 'Sample frequent domestic regional flights across Bangladesh.' },
      { name: 'NOVOAIR', category: 'AIRPLANE', description: 'Sample domestic scheduled flights to major coastal and northern hubs.' },
    ];

    const compIds = new Map<string, number>();
    for (const c of companies) {
      const res = await db.execute(
        `INSERT INTO transport_companies (name, category, logo_url, description, is_active) VALUES (?, ?, NULL, ?, 1)`,
        [c.name, c.category, c.description]
      );
      compIds.set(c.name, res.insertId);
    }

    const addOption = async (
      companyName: string,
      sourceCity: string,
      destSlug: string,
      category: 'BUS' | 'TRAIN' | 'AIRPLANE',
      routeName: string,
      estimatedPrice: number,
      durationText: string,
      description: string
    ) => {
      const companyId = compIds.get(companyName);
      const destinationId = destBySlug.get(destSlug);
      if (!companyId || !destinationId) return;
      await db.execute(
        `INSERT INTO transport_options (company_id, source_city, destination_id, category, route_name, estimated_price, duration_text, description, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [companyId, sourceCity, destinationId, category, routeName, estimatedPrice, durationText, description]
      );
    };

    // Dhaka -> Cox's Bazar (Bus, Train, Air)
    await addOption('Green Line Paribahan', 'Dhaka', 'coxs-bazar', 'BUS', 'Dhaka — Cox\'s Bazar (AC Business)', 1800, '9h 30m', 'Sample estimated fare for AC reclining coach via Chattogram highway.');
    await addOption('Hanif Enterprise', 'Dhaka', 'coxs-bazar', 'BUS', 'Dhaka — Cox\'s Bazar (Non-AC Hino)', 1000, '10h 30m', 'Sample budget highway coach fare estimate per person.');
    await addOption('Shohagh Paribahan', 'Dhaka', 'coxs-bazar', 'BUS', 'Dhaka — Cox\'s Bazar (AC Sleeper)', 2200, '9h 15m', 'Sample sleeper coach estimated fare.');
    await addOption('Bangladesh Railway', 'Dhaka', 'coxs-bazar', 'TRAIN', 'Cox\'s Bazar Express (Shovon Chair)', 695, '8h 30m', 'Sample estimated non-AC chair ticket from Kamalapur.');
    await addOption('Bangladesh Railway', 'Dhaka', 'coxs-bazar', 'TRAIN', 'Parjotak Express (Snigdha AC)', 1325, '8h 20m', 'Sample estimated AC chair ticket on direct rail line.');
    await addOption('US-Bangla Airlines', 'Dhaka', 'coxs-bazar', 'AIRPLANE', 'DAC — CXB Domestic Economy', 4800, '1h 05m', 'Sample estimated one-way airfare from Hazrat Shahjalal Intl.');
    await addOption('Biman Bangladesh Airlines', 'Dhaka', 'coxs-bazar', 'AIRPLANE', 'DAC — CXB Economy Saver', 4600, '1h 05m', 'Sample estimated domestic ticket price.');
    await addOption('NOVOAIR', 'Dhaka', 'coxs-bazar', 'AIRPLANE', 'DAC — CXB Standard Domestic', 4950, '1h 05m', 'Sample estimated domestic regional flight fare.');

    // Chattogram -> Cox's Bazar
    await addOption('Green Line Paribahan', 'Chattogram', 'coxs-bazar', 'BUS', 'Chattogram — Cox\'s Bazar (AC)', 650, '4h 00m', 'Sample coastal highway AC coach estimate.');
    await addOption('Hanif Enterprise', 'Chattogram', 'coxs-bazar', 'BUS', 'Chattogram — Cox\'s Bazar (Standard)', 420, '4h 30m', 'Sample economy coach estimate.');
    await addOption('Bangladesh Railway', 'Chattogram', 'coxs-bazar', 'TRAIN', 'Cox\'s Bazar Special (Shovon)', 250, '3h 15m', 'Sample regional rail fare estimate.');

    // Dhaka -> Sylhet (Bus, Train, Air)
    await addOption('Green Line Paribahan', 'Dhaka', 'sylhet', 'BUS', 'Dhaka — Sylhet (AC Business)', 1200, '6h 00m', 'Sample AC coach fare estimate via N2 highway.');
    await addOption('Hanif Enterprise', 'Dhaka', 'sylhet', 'BUS', 'Dhaka — Sylhet (Non-AC)', 680, '6h 45m', 'Sample standard bus fare estimate.');
    await addOption('Bangladesh Railway', 'Dhaka', 'sylhet', 'TRAIN', 'Parabat Express (Shovon Chair)', 375, '6h 30m', 'Sample intercity train seat estimate.');
    await addOption('Bangladesh Railway', 'Dhaka', 'sylhet', 'TRAIN', 'Kalni Express (Snigdha AC)', 720, '6h 15m', 'Sample AC rail seat estimate.');
    await addOption('US-Bangla Airlines', 'Dhaka', 'sylhet', 'AIRPLANE', 'DAC — ZYL Domestic Economy', 3900, '0h 50m', 'Sample estimated domestic flight to Osmani Airport.');
    await addOption('NOVOAIR', 'Dhaka', 'sylhet', 'AIRPLANE', 'DAC — ZYL Standard Economy', 4100, '0h 50m', 'Sample estimated regional flight fare.');

    // Chattogram -> Sylhet
    await addOption('Bangladesh Railway', 'Chattogram', 'sylhet', 'TRAIN', 'Paharika Express (Shovon Chair)', 440, '8h 30m', 'Sample intercity hill-route rail estimate.');
    await addOption('Green Line Paribahan', 'Chattogram', 'sylhet', 'BUS', 'Chattogram — Sylhet (AC)', 1150, '8h 00m', 'Sample estimated coach fare.');

    // Dhaka -> Sajek Valley (Bus + Hill Transfer)
    await addOption('Hanif Enterprise', 'Dhaka', 'sajek-valley', 'BUS', 'Dhaka — Khagrachhari + Chander Gari', 1450, '10h 00m', 'Sample combined coach and shared jeep estimate to Sajek.');
    await addOption('Shohagh Paribahan', 'Dhaka', 'sajek-valley', 'BUS', 'Dhaka — Dighinala AC + Hill Jeep', 1950, '9h 45m', 'Sample AC coach and local transfer estimate.');
    await addOption('Green Line Paribahan', 'Chattogram', 'sajek-valley', 'BUS', 'Chattogram — Sajek Transfer', 950, '5h 30m', 'Sample regional transit estimate.');

    // Dhaka -> Bandarban
    await addOption('Hanif Enterprise', 'Dhaka', 'bandarban', 'BUS', 'Dhaka — Bandarban (Non-AC)', 850, '8h 30m', 'Sample overnight direct bus estimate.');
    await addOption('Shohagh Paribahan', 'Dhaka', 'bandarban', 'BUS', 'Dhaka — Bandarban (AC Business)', 1550, '8h 00m', 'Sample AC coach estimate.');
    await addOption('Green Line Paribahan', 'Chattogram', 'bandarban', 'BUS', 'Chattogram — Bandarban Express', 380, '2h 45m', 'Sample regional bus estimate.');

    // Dhaka -> Saint Martin
    await addOption('Green Line Paribahan', 'Dhaka', 'saint-martin', 'BUS', 'Dhaka — Teknaf AC + Ship Estimate', 2600, '13h 00m', 'Sample combined AC bus and seasonal ferry ticket estimate.');
    await addOption('Hanif Enterprise', 'Dhaka', 'saint-martin', 'BUS', 'Dhaka — Teknaf Standard + Ship', 1850, '13h 30m', 'Sample budget bus and ferry crossing estimate.');
    await addOption('US-Bangla Airlines', 'Dhaka', 'saint-martin', 'AIRPLANE', 'DAC — CXB Air + Coastal Ferry', 6200, '4h 30m', 'Sample domestic flight plus seasonal island ferry estimate.');

    // Dhaka -> Sundarbans (Khulna Gateway)
    await addOption('Green Line Paribahan', 'Dhaka', 'sundarbans', 'BUS', 'Dhaka — Khulna AC (Padma Bridge)', 1100, '4h 45m', 'Sample fast highway coach estimate via Padma Bridge.');
    await addOption('Hanif Enterprise', 'Dhaka', 'sundarbans', 'BUS', 'Dhaka — Khulna Standard Coach', 650, '5h 15m', 'Sample economy coach estimate to Khulna gateway.');
    await addOption('Bangladesh Railway', 'Dhaka', 'sundarbans', 'TRAIN', 'Sundarban Express (Snigdha AC)', 960, '7h 30m', 'Sample intercity rail estimate to Khulna station.');
    await addOption('US-Bangla Airlines', 'Dhaka', 'sundarbans', 'AIRPLANE', 'DAC — JSR Air + Khulna Transfer', 4300, '2h 15m', 'Sample domestic flight to Jashore plus road transfer.');

    // Dhaka -> Rangamati
    await addOption('Hanif Enterprise', 'Dhaka', 'rangamati', 'BUS', 'Dhaka — Rangamati Direct (Non-AC)', 800, '8h 00m', 'Sample direct overnight coach estimate.');
    await addOption('Shohagh Paribahan', 'Dhaka', 'rangamati', 'BUS', 'Dhaka — Rangamati (AC)', 1400, '7h 45m', 'Sample AC coach fare estimate.');
    await addOption('Green Line Paribahan', 'Chattogram', 'rangamati', 'BUS', 'Chattogram — Rangamati Express', 320, '2h 30m', 'Sample short hill-highway bus estimate.');

    // Dhaka -> Kuakata
    await addOption('Green Line Paribahan', 'Dhaka', 'kuakata', 'BUS', 'Dhaka — Kuakata AC (Padma Bridge)', 1350, '6h 30m', 'Sample direct AC coach estimate via Padma Bridge.');
    await addOption('Hanif Enterprise', 'Dhaka', 'kuakata', 'BUS', 'Dhaka — Kuakata Standard Coach', 800, '7h 15m', 'Sample non-AC direct coach fare estimate.');
    await addOption('US-Bangla Airlines', 'Dhaka', 'kuakata', 'AIRPLANE', 'DAC — BZL Air + Kuakata Road', 4400, '3h 15m', 'Sample flight to Barishal plus coastal highway transfer.');
  }

  // 3. Seed Sample Hotels & Room Types
  const hotelCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM hotels');
  if (!hotelCount || Number(hotelCount.c) === 0) {
    const seedHotel = async (
      destSlug: string,
      name: string,
      locationInfo: string,
      description: string,
      imageUrl: string,
      ratingLabel: string,
      rooms: Array<{ name: string; beds: number; maxGuests: number; price: number; desc: string }>
    ) => {
      const destId = destBySlug.get(destSlug);
      if (!destId) return;
      const res = await db.execute(
        `INSERT INTO hotels (destination_id, name, location_info, description, image_url, rating_label, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [destId, name, locationInfo, description, imageUrl, ratingLabel]
      );
      for (const r of rooms) {
        await db.execute(
          `INSERT INTO room_types (hotel_id, name, beds_per_room, max_guests, price_per_night, description, is_active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [res.insertId, r.name, r.beds, r.maxGuests, r.price, r.desc]
        );
      }
    };

    await seedHotel(
      'coxs-bazar',
      'Sampan Horizon Beach Resort',
      "Kolatoli Marine Drive, Cox's Bazar",
      'Sample coastal hotel near Kolatoli shoreline with bright sea-facing balconies and peaceful garden courtyards.',
      SEED_IMAGES.hotel,
      '4-Star Sample',
      [
        { name: 'Standard Double Room (1 King Bed)', beds: 1, maxGuests: 2, price: 2800, desc: 'Estimated per-room nightly rate with balcony view.' },
        { name: 'Deluxe Twin Room (2 Beds)', beds: 2, maxGuests: 4, price: 3800, desc: 'Estimated per-room rate suitable for families or friends.' },
        { name: 'Oceanfront Family Suite (2 Queen Beds)', beds: 2, maxGuests: 4, price: 6200, desc: 'Estimated suite rate overlooking Bay of Bengal.' },
      ]
    );
    await seedHotel(
      'coxs-bazar',
      'Inani Palm Eco Lodge',
      "Inani Beach Road, Cox's Bazar",
      'Quiet sample boutique lodge tucked close to the coral rocks of Inani Beach along Marine Drive.',
      SEED_IMAGES.coxsBazar,
      '3-Star Sample',
      [
        { name: 'Garden Couple Room (1 Bed)', beds: 1, maxGuests: 2, price: 2000, desc: 'Estimated per-room nightly rate.' },
        { name: 'Coastal Twin Room (2 Beds)', beds: 2, maxGuests: 4, price: 2600, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'sylhet',
      'Surma Tea Garden Retreat',
      'Srimangal Tea Belt, Sylhet Division',
      'Sample hilltop eco-resort surrounded by terraced green tea estates and shaded walking trails.',
      SEED_IMAGES.hotel,
      '4-Star Sample',
      [
        { name: 'Tea-View Cottage (1 Queen Bed)', beds: 1, maxGuests: 2, price: 3200, desc: 'Estimated nightly rate per cottage room.' },
        { name: 'Estate Twin Villa (2 Beds)', beds: 2, maxGuests: 4, price: 4600, desc: 'Estimated nightly rate per spacious room.' },
      ]
    );
    await seedHotel(
      'sylhet',
      'Zindabazar Green Inn',
      'Zindabazar, Sylhet City',
      'Clean sample city hotel offering convenient access to Jaflong, Ratargul, and Sylhet Railway Station.',
      SEED_IMAGES.sylhet,
      '3-Star Sample',
      [
        { name: 'City Standard Room (1 Bed)', beds: 1, maxGuests: 2, price: 1800, desc: 'Estimated per-room nightly rate.' },
        { name: 'Family Double Twin (2 Beds)', beds: 2, maxGuests: 4, price: 2500, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'sajek-valley',
      'Meghpunji Cloud Ridge Cottages',
      'Ruilui Para, Sajek Valley',
      'Sample wooden hillside cottages positioned directly above the morning cloud valley.',
      SEED_IMAGES.sajek,
      'Eco Cottage Sample',
      [
        { name: 'Cloud Balcony Cabin (1 Double Bed)', beds: 1, maxGuests: 2, price: 2600, desc: 'Estimated nightly rate per cabin.' },
        { name: 'Hilltop Group Cottage (2 Double Beds)', beds: 2, maxGuests: 4, price: 3600, desc: 'Estimated nightly rate per room.' },
      ]
    );

    await seedHotel(
      'bandarban',
      'Sangu Valley Highland Resort',
      'Meghla — Nilachal Road, Bandarban',
      'Sample hill-view lodge with breezy timber decks overlooking forested Bandarban ridges.',
      SEED_IMAGES.bandarban,
      '3-Star Sample',
      [
        { name: 'Hillside Standard Room (1 Bed)', beds: 1, maxGuests: 2, price: 2200, desc: 'Estimated per-room nightly rate.' },
        { name: 'Highland Twin Suite (2 Beds)', beds: 2, maxGuests: 4, price: 3400, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'saint-martin',
      'Narikel Coral Beach Cottages',
      "West Beach, Saint Martin's Island",
      'Sample beachfront eco-cottages steps from clear turquoise tidal waters and coconut palms.',
      SEED_IMAGES.saintMartin,
      'Eco Resort Sample',
      [
        { name: 'Coral Breeze Hut (1 Bed)', beds: 1, maxGuests: 2, price: 2500, desc: 'Estimated per-room nightly rate.' },
        { name: 'Seafront Twin Cottage (2 Beds)', beds: 2, maxGuests: 4, price: 3900, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'sundarbans',
      'Mangrove Gate Riverside Lodge',
      'Mongla — Khulna Eco Corridor',
      'Sample eco-lodge serving as a serene base before and after Sundarbans mangrove boat expeditions.',
      SEED_IMAGES.sundarbans,
      'Eco Lodge Sample',
      [
        { name: 'Riverfront Cabin (1 Bed)', beds: 1, maxGuests: 2, price: 2400, desc: 'Estimated per-room nightly rate.' },
        { name: 'Expedition Twin Room (2 Beds)', beds: 2, maxGuests: 4, price: 3300, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'rangamati',
      'Kaptai Mirror Lake Resort',
      'Kaptai Lake Shore, Rangamati',
      'Sample lakeside retreat featuring panoramic decks over calm emerald waters.',
      SEED_IMAGES.hotel,
      '3-Star Sample',
      [
        { name: 'Lakeview Double Room (1 Bed)', beds: 1, maxGuests: 2, price: 2300, desc: 'Estimated per-room nightly rate.' },
        { name: 'Lakefront Twin Room (2 Beds)', beds: 2, maxGuests: 4, price: 3200, desc: 'Estimated per-room nightly rate.' },
      ]
    );

    await seedHotel(
      'kuakata',
      'Sagar Kannya Horizon Hotel',
      'Zero Point Beach Road, Kuakata',
      'Sample coastal hotel within walking distance of sunrise and sunset viewing points.',
      SEED_IMAGES.hotel,
      '3-Star Sample',
      [
        { name: 'Sunrise Standard Room (1 Bed)', beds: 1, maxGuests: 2, price: 1900, desc: 'Estimated per-room nightly rate.' },
        { name: 'Beachfront Twin Room (2 Beds)', beds: 2, maxGuests: 4, price: 2900, desc: 'Estimated per-room nightly rate.' },
      ]
    );
  }

  // 4. Seed CMS Media Library
  const mediaCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM cms_media');
  if (!mediaCount || Number(mediaCount.c) === 0) {
    const mediaAssets = [
      { title: 'Bangladesh Tea Hills Sunrise Hero', alt: 'Golden sunrise over emerald Bangladesh tea estates', file: 'hero_bangladesh_travel.jpg', url: SEED_IMAGES.hero },
      { title: "Cox's Bazar Golden Sunset", alt: "Traditional wooden sampan boats on Cox's Bazar beach", file: 'dest_coxs_bazar.jpg', url: SEED_IMAGES.coxsBazar },
      { title: 'Sajek Valley Cloud Sea', alt: 'Morning cloud blanket below Sajek Valley hillside cottages', file: 'dest_sajek_valley.jpg', url: SEED_IMAGES.sajek },
      { title: 'Sylhet Srimangal Tea Gardens', alt: 'Lush green terraced tea hills in Sylhet', file: 'dest_sylhet_tea.jpg', url: SEED_IMAGES.sylhet },
      { title: 'Sundarbans Mangrove Creek', alt: 'Wooden expedition boat cruising Sundarbans mangrove waterways', file: 'dest_sundarbans.jpg', url: SEED_IMAGES.sundarbans },
      { title: "Saint Martin's Coral Shoreline", alt: "Turquoise waters and palms at Saint Martin's Island", file: 'dest_saint_martin.jpg', url: SEED_IMAGES.saintMartin },
      { title: 'Bandarban Highland Peaks', alt: 'Misty emerald mountain peaks and lake in Bandarban', file: 'dest_bandarban.jpg', url: SEED_IMAGES.bandarban },
      { title: 'Bangladesh Eco-Resort Suite', alt: 'Minimalist teak wood eco-resort interior overlooking greenery', file: 'hotel_luxury_resort.jpg', url: SEED_IMAGES.hotel },
    ];
    for (const m of mediaAssets) {
      await db.execute(
        `INSERT INTO cms_media (title, alt_text, file_name, file_url, mime_type, size_bytes) VALUES (?, ?, ?, ?, 'image/jpeg', 245000)`,
        [m.title, m.alt, m.file, m.url]
      );
    }
  }

  // 5. Seed CMS Pages & Structured Sections (Home, About, Contact)
  const pageCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM cms_pages');
  if (!pageCount || Number(pageCount.c) === 0) {
    const homeRes = await db.execute(
      `INSERT INTO cms_pages (title, slug, meta_title, meta_description, status, published_at)
       VALUES ('Home', 'home', 'GhuriGo — Explore Bangladesh, Plan Smart, Travel Within Your Budget',
       'Plan domestic trips across Bangladesh, compare sample bus, train, and air fares, explore hotels, and calculate accurate BDT travel budgets.', 'PUBLISHED', datetime('now'))`
        .replace("datetime('now')", db.driver === 'mysql' ? 'NOW()' : "datetime('now')")
    );
    const homeId = homeRes.insertId;

    const homeSections = [
      {
        key: 'hero',
        type: 'HERO',
        title: 'Homepage Hero Banner',
        order: 1,
        content: {
          heading: 'Explore Bangladesh, Plan Smart, Travel Within Your Budget.',
          description:
            'Compare sample domestic bus, train, and flight options across Bangladesh, configure hotel rooms per night, and calculate transparent BDT travel budgets before you go.',
          buttonText: 'Start Planning a Trip',
          buttonUrl: '/dashboard/plan-trip',
          secondaryButtonText: 'Browse Destinations',
          secondaryButtonUrl: '/destinations',
          backgroundImage: SEED_IMAGES.hero,
          disclaimer: 'All transport fares, hotel rates, and bookings on GhuriGo are sample estimates for domestic trip planning.',
        },
      },
      {
        key: 'featured_destinations',
        type: 'DESTINATION_GRID',
        title: 'Featured Bangladesh Destinations',
        order: 2,
        content: {
          heading: 'Featured Destinations Across Bangladesh',
          subheading: 'From the unbroken shoreline of Cox’s Bazar to the cloud ridges of Sajek Valley and emerald tea gardens of Sylhet.',
          mode: 'FEATURED',
          limit: 4,
        },
      },
      {
        key: 'how_it_works',
        type: 'FEATURE_GRID',
        title: 'How GhuriGo Works',
        order: 3,
        content: {
          heading: 'Four Clear Steps From Idea to BDT Budget',
          subheading: 'Built strictly for Bangladesh domestic travel—without hidden restaurant markups or confusing third-party redirects.',
          items: [
            {
              step: '01',
              title: 'Choose Route & Dates',
              description: 'Enter your departure city manually or with geolocation, pick a Bangladesh destination, dates, and traveler count.',
            },
            {
              step: '02',
              title: 'Compare Sample Transport',
              description: 'Review manually curated sample Bus, Train, and Airplane options with estimated one-way and round-trip fares.',
            },
            {
              step: '03',
              title: 'Configure Hotel Rooms',
              description: 'Pick a local sample hotel, room type, and exact room count—calculated strictly per room per night.',
            },
            {
              step: '04',
              title: 'Save or Demo Book',
              description: 'Review total and per-person BDT estimates, save your plan to edit anytime, or generate a demo booking reference.',
            },
          ],
        },
      },
      {
        key: 'popular_destinations',
        type: 'DESTINATION_GRID',
        title: 'Popular Domestic Routes',
        order: 4,
        content: {
          heading: 'Popular Domestic Escapes',
          subheading: 'Explore sample hotels and curated routes across coastal islands, mangrove deltas, and hill tracts.',
          mode: 'POPULAR',
          limit: 6,
        },
      },
      {
        key: 'platform_stats',
        type: 'STATISTICS',
        title: 'Transparent Planning Scope',
        order: 5,
        content: {
          heading: 'Built Around Clarity & Honest Estimation',
          items: [
            { value: '8', label: 'Curated Bangladesh Destinations' },
            { value: '3 Modes', label: 'Bus, Train & Domestic Air Samples' },
            { value: '100% BDT', label: 'Server-Verified Room & Fare Math' },
            { value: '0 Fees', label: 'Zero Hidden Charges or Fake Live Claims' },
          ],
        },
      },
      {
        key: 'promo_cta',
        type: 'CTA',
        title: 'Travel Planning Call to Action',
        order: 6,
        content: {
          heading: 'Ready to Map Your Next Domestic Trip?',
          description: 'Create a free verified account to save unlimited itineraries, compare sample routes side by side, and review per-person BDT breakdowns.',
          buttonText: 'Create Free Account',
          buttonUrl: '/register',
        },
      },
      {
        key: 'faq',
        type: 'FAQ',
        title: 'Frequently Asked Questions',
        order: 7,
        content: {
          heading: 'Common Questions About GhuriGo',
          items: [
            {
              question: 'Are ticket prices and hotel rates live reservations?',
              answer: 'No. Every transport fare, hotel nightly rate, and demo booking on GhuriGo is manually maintained sample estimate data designed for trip budgeting.',
            },
            {
              question: 'Does the budget include restaurant or food expenses?',
              answer: 'No. GhuriGo deliberately focuses on transparent transportation and per-room hotel accommodation estimates so travelers keep full flexibility over dining.',
            },
            {
              question: 'How is hotel accommodation cost calculated?',
              answer: 'Accommodation is always calculated as Price per Room per Night × Number of Rooms × Number of Nights—never multiplied by the number of beds.',
            },
          ],
        },
      },
    ];

    for (const s of homeSections) {
      const jsonStr = JSON.stringify(s.content);
      await db.execute(
        `INSERT INTO cms_sections (page_id, section_key, section_type, title, sort_order, is_visible, draft_content_json, published_content_json, status)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, 'PUBLISHED')`,
        [homeId, s.key, s.type, s.title, s.order, jsonStr, jsonStr]
      );
    }

    // About Page
    const aboutRes = await db.execute(
      `INSERT INTO cms_pages (title, slug, meta_title, meta_description, status, published_at)
       VALUES ('About GhuriGo', 'about', 'About GhuriGo — Bangladesh Domestic Travel Planner',
       'Learn how GhuriGo helps travelers plan smart domestic journeys across Bangladesh with transparent BDT estimation.', 'PUBLISHED', ${db.driver === 'mysql' ? 'NOW()' : "datetime('now')"})`
    );
    const aboutSections = [
      {
        key: 'about_hero',
        type: 'HERO',
        title: 'About Hero',
        order: 1,
        content: {
          heading: 'Thoughtful Domestic Travel Planning for Bangladesh.',
          description:
            'GhuriGo was built so students, families, and weekend explorers across Bangladesh can estimate real trip budgets clearly—comparing coaches, trains, flights, and rooms in one calm workspace.',
          buttonText: 'Explore Destinations',
          buttonUrl: '/destinations',
          backgroundImage: SEED_IMAGES.sylhet,
        },
      },
      {
        key: 'about_story',
        type: 'IMAGE_TEXT',
        title: 'Why We Built GhuriGo',
        order: 2,
        content: {
          heading: 'Transparent Estimates Without Guesswork',
          body: 'Planning a group trip from Dhaka to Cox’s Bazar, Sylhet, or Sajek Valley often meant juggling scattered spreadsheets for bus tickets, return fares, and hotel room splits. GhuriGo unifies curated domestic routes and per-room accommodation calculators into a single server-validated budgeting platform.',
          imageUrl: SEED_IMAGES.sundarbans,
          imageAlt: 'Sundarbans mangrove expedition boat in Bangladesh',
        },
      },
    ];
    for (const s of aboutSections) {
      const jsonStr = JSON.stringify(s.content);
      await db.execute(
        `INSERT INTO cms_sections (page_id, section_key, section_type, title, sort_order, is_visible, draft_content_json, published_content_json, status)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, 'PUBLISHED')`,
        [aboutRes.insertId, s.key, s.type, s.title, s.order, jsonStr, jsonStr]
      );
    }

    // Contact Page
    const contactRes = await db.execute(
      `INSERT INTO cms_pages (title, slug, meta_title, meta_description, status, published_at)
       VALUES ('Contact Us', 'contact', 'Contact GhuriGo', 'Reach the GhuriGo team in Dhaka for destination data suggestions or support.', 'PUBLISHED', ${db.driver === 'mysql' ? 'NOW()' : "datetime('now')"})`
    );
    const contactHero = JSON.stringify({
      heading: 'Get in Touch With the GhuriGo Team',
      description: 'Have a question about domestic routes, sample hotel data, or platform feedback? Send us a message and our editorial team will review it.',
      buttonText: 'View Destinations',
      buttonUrl: '/destinations',
      backgroundImage: SEED_IMAGES.bandarban,
    });
    await db.execute(
      `INSERT INTO cms_sections (page_id, section_key, section_type, title, sort_order, is_visible, draft_content_json, published_content_json, status)
       VALUES (?, 'contact_hero', 'HERO', 'Contact Banner', 1, 1, ?, ?, 'PUBLISHED')`,
      [contactRes.insertId, contactHero, contactHero]
    );
  }

  // 6. Seed Navigation Items
  const navCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM navigation_items');
  if (!navCount || Number(navCount.c) === 0) {
    const navItems = [
      { label: 'Home', url: '/', sortOrder: 1 },
      { label: 'Destinations', url: '/destinations', sortOrder: 2 },
      { label: 'Plan Trip', url: '/dashboard/plan-trip', sortOrder: 3 },
      { label: 'About', url: '/about', sortOrder: 4 },
      { label: 'Contact', url: '/contact', sortOrder: 5 },
    ];
    for (const n of navItems) {
      await db.execute(
        `INSERT INTO navigation_items (label, url, parent_id, sort_order, is_enabled) VALUES (?, ?, NULL, ?, 1)`,
        [n.label, n.url, n.sortOrder]
      );
    }
  }

  // 7. Seed Footer Settings
  const footerCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM footer_settings');
  if (!footerCount || Number(footerCount.c) === 0) {
    await db.execute(
      `INSERT INTO footer_settings (description, links_json, contact_email, contact_phone, contact_address, social_json, copyright_text, is_visible)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        'GhuriGo is a Bangladesh domestic travel planning and BDT budget estimation platform. All transport fares, hotel rates, and bookings are sample estimates—not real reservations.',
        JSON.stringify([
          { label: 'Home', url: '/' },
          { label: 'Destinations', url: '/destinations' },
          { label: 'Plan a Trip', url: '/dashboard/plan-trip' },
          { label: 'About Us', url: '/about' },
          { label: 'Contact', url: '/contact' },
        ]),
        'hello@ghurigo.com.bd',
        '+880 1700-000000',
        'House 14, Road 7, Dhanmondi, Dhaka 1209, Bangladesh',
        JSON.stringify([
          { label: 'Facebook', url: 'https://facebook.com' },
          { label: 'Instagram', url: 'https://instagram.com' },
          { label: 'YouTube', url: 'https://youtube.com' },
        ]),
        '© 2026 GhuriGo. Explore Bangladesh, Plan Smart, Travel Within Your Budget.',
      ]
    );
  }

  // 8. Seed Global Website Settings
  const settingsCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM website_settings');
  if (!settingsCount || Number(settingsCount.c) === 0) {
    await db.execute(
      `INSERT INTO website_settings (site_name, tagline, logo_url, favicon_url, contact_email, contact_phone, social_json, default_meta_title, default_meta_description)
       VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
      [
        'GhuriGo',
        'Explore Bangladesh, Plan Smart, Travel Within Your Budget.',
        'hello@ghurigo.com.bd',
        '+880 1700-000000',
        JSON.stringify([
          { label: 'Facebook', url: 'https://facebook.com' },
          { label: 'Instagram', url: 'https://instagram.com' },
        ]),
        'GhuriGo — Explore Bangladesh, Plan Smart, Travel Within Your Budget',
        'Plan domestic trips across Bangladesh, compare sample bus, train, and air options, explore hotels, and calculate accurate BDT travel budgets.',
      ]
    );
  }
}
