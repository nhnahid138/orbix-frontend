import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BLOG_CATEGORIES, blogCategoryLabel, formatBlogDate, getBlogPosts } from "../../lib/blog";
import { PageTitle } from "../shop-shell";
import styles from "./blog.module.css";

export const metadata: Metadata = {
  title: "Blog — Orbix",
  description: "The latest AI news, new phones and product news from Orbix.",
};

export default function BlogPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  return (
    <Suspense fallback={<main className="store-page" aria-busy="true" aria-label="Loading blog posts" />}>
      <BlogList searchParams={searchParams} />
    </Suspense>
  );
}

async function BlogList({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const active = BLOG_CATEGORIES.some((item) => item.value && item.value === category) ? category : undefined;
  const posts = await getBlogPosts(active);

  return (
    <main className={`store-page ${styles.blog}`}>
      <PageTitle
        eyebrow="ORBIX BLOG"
        title="News & stories"
        text="New AI news, the latest phones and product news — one fresh post every day."
      />

      <nav className={styles.filters} aria-label="Filter blog posts by category">
        {BLOG_CATEGORIES.map((item) => {
          const href = item.value ? `/blog?category=${item.value}` : "/blog";
          const isActive = (active ?? "") === item.value;
          return (
            <Link key={item.label} href={href} data-active={isActive} aria-current={isActive ? "page" : undefined}>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {posts.length ? (
        <div className={styles.grid}>
          {posts.map((post) => (
            <article className={styles.card} key={post.id}>
              <Link href={`/blog/${post.slug}`} className={styles.image} aria-label={`Read ${post.title}`}>
                {post.coverImage ? <img src={post.coverImage} alt="" loading="lazy" /> : <span className={styles.placeholder}>Orbix</span>}
              </Link>
              <div className={styles.cardBody}>
                <p className={styles.meta}>
                  <span>{blogCategoryLabel(post.category)}</span>
                  {post.publishedAt && <span>{formatBlogDate(post.publishedAt)}</span>}
                </p>
                <h2><Link href={`/blog/${post.slug}`}>{post.title}</Link></h2>
                {post.excerpt && <p className={styles.excerpt}>{post.excerpt}</p>}
                <Link href={`/blog/${post.slug}`} className={styles.readMore}>Read more →</Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="catalog-empty" aria-labelledby="blog-empty-title">
          <h2 id="blog-empty-title">{active ? `No posts in ${blogCategoryLabel(active)} yet` : "No blog posts yet"}</h2>
          <p>Our first post is on its way. Check back soon for AI news and the latest phones.</p>
          <Link className="catalog-empty-action" href={active ? "/blog" : "/"}>{active ? "Read all posts" : "Back to home"}</Link>
        </section>
      )}
    </main>
  );
}
