import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { FooterSetting, NavigationItem, WebsiteSetting } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface SiteConfigValue {
  settings: WebsiteSetting | null;
  footer: FooterSetting | null;
  navigation: NavigationItem[];
  loading: boolean;
  refreshSiteConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigValue | null>(null);

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<WebsiteSetting | null>(null);
  const [footer, setFooter] = useState<FooterSetting | null>(null);
  const [navigation, setNavigation] = useState<NavigationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSiteConfig = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: WebsiteSetting | null;
        footer: FooterSetting | null;
        navigation: NavigationItem[];
      }>('/api/public/site-config');
      setSettings(data.settings);
      setFooter(data.footer);
      setNavigation(data.navigation || []);
      if (data.settings?.defaultMetaTitle) {
        document.title = data.settings.defaultMetaTitle;
      }
    } catch (err) {
      console.error('Failed to load site config:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSiteConfig();
  }, [refreshSiteConfig]);

  return (
    <SiteConfigContext.Provider
      value={{ settings, footer, navigation, loading, refreshSiteConfig }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) throw new Error('useSiteConfig must be used inside SiteConfigProvider');
  return ctx;
}
