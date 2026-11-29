import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blogCategoryLabel, formatBlogDate, getBlogPost } from "../../../lib/blog";
import styles from "../blog.module.css";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (!post) return { title: "Post not found — Orbix Blog" };
  return {
    title: `${post.title} — Orbix Blog`,
    description: post.excerpt ?? undefined,
  };
}

function renderContent(content: string) {
  const blocks = content.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return blocks.map((block, index) => {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length === 1 && lines[0].startsWith("## ")) {
      return <h2 key={index}>{lines[0].replace(/^##\s+/, "")}</h2>;
    }
    if (lines.length === 1 && lines[0].startsWith("# ")) {
      return <h2 key={index}>{lines[0].replace(/^#\s+/, "")}</h2>;
    }
    if (lines.length > 0 && lines.every((line) => line.startsWith("- ") || line.startsWith("• "))) {
      return (
        <ul key={index}>
          {lines.map((line, lineIndex) => <li key={lineIndex}>{line.replace(/^[-•]\s+/, "")}</li>)}
        </ul>
      );
    }
    // Plain text only: React escapes the text, so HTML from the API is
    // shown as text instead of being injected into the page.
    return <p key={index}>{lines.join(" ")}</p>;
  });
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (!post) notFound();

  return (
    <main className={`store-page ${styles.blog}`}>
      <article className={styles.article}>
        <nav className={styles.crumbs} aria-label="Breadcrumb">
          <Link href="/">Home</Link><span aria-hidden="true">›</span>
          <Link href="/blog">Blog</Link><span aria-hidden="true">›</span>
          <span aria-current="page">{post.title}</span>
        </nav>

        <p className={styles.meta}>
          <span>{blogCategoryLabel(post.category)}</span>
          {post.publishedAt && <span>{formatBlogDate(post.publishedAt)}</span>}
        </p>
        <h1>{post.title}</h1>
        {post.excerpt && <p className={styles.excerpt}>{post.excerpt}</p>}
        {post.tags?.length > 0 && (
          <p className={styles.tags}>{post.tags.map((tag) => <span key={tag}>{tag}</span>)}</p>
        )}
        {post.coverImage && <img className={styles.cover} src={post.coverImage} alt="" fetchPriority="high" />}

        <div className={styles.content}>{renderContent(post.content ?? "")}</div>

        <Link href="/blog" className={`under-link ${styles.back}`}>← Back to all posts</Link>
      </article>
    </main>
  );
}
