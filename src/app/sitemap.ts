import { MetadataRoute } from 'next';
import { ROUTES, SITE_URL } from '@/constants';

/** The other pages only open once signed in */
export default function sitemap(): MetadataRoute.Sitemap {
    return [
        {
            url: SITE_URL,
            lastModified: new Date(),
            changeFrequency: 'daily',
            priority: 1,
        },
        {
            url: `${SITE_URL}${ROUTES.HOW_TO_USE}`,
            lastModified: new Date(),
            changeFrequency: 'weekly',
            priority: 0.8,
        },
    ];
}
