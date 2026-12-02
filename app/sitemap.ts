import type { MetadataRoute } from "next";

export const revalidate = 3600;

const SITE_URL = "https://www.orbixbd.tech";

type ApiProduct = {
  slug: string;
  status?: string;
  updatedAt?: string;
};

type ApiBlogPost = {
  slug: string;
  publishedAt?: string | null;
  updatedAt?: string;
};

function apiBase(): string {
  const base =
    process.env.NEXT_PUBLIC_API_URL ?? "https://orbix.thepixtech.com";
  return base.replace(/\/$/, "");
}

async function fetchAllPages<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${apiBase()}${path}?limit=100&page=${page}`);
    if (!response.ok) throw new Error(`Sitemap source unavailable: ${path}`);
    const result = (await response.json()) as { items: T[]; total: number };
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) break;
  }
  return items;
}

async function productEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    const products = await fetchAllPages<ApiProduct>("/api/v1/products");
    return products
      .filter(
        (product) =>
          product.slug && (!product.status || product.status === "active"),
      )
      .map((product) => ({
        url: `${SITE_URL}/products/${encodeURIComponent(product.slug)}`,
        lastModified: product.updatedAt
          ? new Date(product.updatedAt)
          : undefined,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }));
  } catch {
    return [];
  }
}

async function blogEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    const posts = await fetchAllPages<ApiBlogPost>("/api/v1/blog");
    return posts
      .filter((post) => post.slug)
      .map((post) => ({
        url: `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`,
        lastModified: post.updatedAt
          ? new Date(post.updatedAt)
          : post.publishedAt
            ? new Date(post.publishedAt)
            : undefined,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      }));
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_URL}/products`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/blog`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/contact`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/faq`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/shipping`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
  const [products, posts] = await Promise.all([productEntries(), blogEntries()]);
  return [...staticEntries, ...products, ...posts];
}
