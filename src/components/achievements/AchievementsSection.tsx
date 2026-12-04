"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, MouseEvent, SyntheticEvent } from "react";
import "./achievements.css";

type Slide = {
  type: "image" | "video" | "doc";
  url: string;
  thumb?: string | null;
  label?: string;
  caption?: string;
};
type LinkItem = { label: string; url: string };
type Variant = "feature" | "visual" | "story" | "plain";
type Achievement = {
  key: string;
  year: string;
  title: string;
  issuer?: string;
  issued?: string;
  body?: string;
  kind?: string;
  slides: Slide[];
  links: LinkItem[];
  images: number;
  videos: number;
  docs: number;
  variant: Variant;
  openable: boolean;
};

const IMG = /\.(png|jpe?g|gif|webp|avif|svg)(?:[?#]|$)/i;
const FILE_VIDEO = /\.(mp4|webm|ogg|mov)(?:[?#]|$)/i;
const HOSTED_VIDEO = /youtube\.com|youtu\.be|vimeo\.com/i;

const isImage = (url = "", type = "") => type.startsWith("image/") || IMG.test(url);
const isVideo = (url = "", type = "") =>
  type.startsWith("video/") || FILE_VIDEO.test(url) || HOSTED_VIDEO.test(url);

function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1) || null;
    if (u.hostname.includes("youtube.com"))
      return u.searchParams.get("v") || u.pathname.split("/").filter(Boolean).pop() || null;
  } catch {}
  return null;
}

function videoThumb(url: string): string | null {
  const id = youtubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

function embedUrl(url: string): string | null {
  const yt = youtubeId(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0&autoplay=1`;
  try {
    const u = new URL(url);
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      return id ? `https://player.vimeo.com/video/${id}?autoplay=1` : null;
    }
  } catch {}
  return null;
}

function normalize(raw: any, index: number): Achievement {
  const slides: Slide[] = [];
  const links: LinkItem[] = [];
  const seen = new Set<string>();

  const addSlide = (url?: string | null, type = "", meta: { label?: string; caption?: string } = {}) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    if (isImage(url, type)) slides.push({ type: "image", url, ...meta });
    else if (isVideo(url, type)) slides.push({ type: "video", url, thumb: videoThumb(url), ...meta });
    else slides.push({ type: "doc", url, ...meta });
  };
  const addLink = (url?: string | null, label = "Open link") => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    links.push({ label, url });
  };

  (Array.isArray(raw.media) ? raw.media : []).forEach((m: any) =>
    addSlide(m.url, m.type || "", { label: m.label || m.name, caption: m.caption })
  );

  if (raw.evidence) {
    addSlide(/^https?:/i.test(raw.evidence) ? raw.evidence : `/evidence/${raw.evidence}`);
  }

  (Array.isArray(raw.links) ? raw.links : []).forEach((l: any) => {
    const url = l.url || l.href;
    const label = l.label || l.title || "Open link";
    if (!url) return;
    if (isImage(url) || isVideo(url)) addSlide(url, "", { label });
    else addLink(url, label);
  });

  if (raw.url) {
    if (isVideo(raw.url)) addSlide(raw.url, "", { label: raw.source });
    else addLink(raw.url, raw.source || "Open feature");
  }
  if (raw.url2) addLink(raw.url2, raw.source2 || "Read press");

  const images = slides.filter((s) => s.type === "image").length;
  const videos = slides.filter((s) => s.type === "video").length;
  const docs = slides.filter((s) => s.type === "doc").length;
  const hasVisual = images + videos > 0;
  const body = (raw.body || "").trim();

  const variant: Variant = hasVisual
    ? body || images + videos > 1
      ? "feature"
      : "visual"
    : body
      ? "story"
      : "plain";

  return {
    key: `${raw.year}-${raw.title}-${index}`,
    year: String(raw.year ?? ""),
    title: raw.title,
    issuer: raw.issuer,
    issued: raw.issued,
    body,
    kind: raw.kind,
    slides,
    links,
    images,
    videos,
    docs,
    variant,
    openable: true,
  };
}

function Tile({ s, more = 0 }: { s: Slide; more?: number }) {
  const hideBroken = (e: SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.style.display = "none";
  };
  return (
    <div className={`ach-tile is-${s.type}`}>
      {s.type === "image" && <img src={s.url} alt="" loading="lazy" onError={hideBroken} />}
      {s.type === "video" &&
        (s.thumb ? (
          <img src={s.thumb} alt="" loading="lazy" onError={hideBroken} />
        ) : FILE_VIDEO.test(s.url) ? (
          <video src={`${s.url}#t=0.6`} preload="metadata" muted playsInline />
        ) : null)}
      {s.type === "video" && <span className="ach-play" aria-hidden="true" />}
      {s.type === "doc" && <span className="ach-doc-glyph" aria-hidden="true">▤</span>}
      {more > 0 && <span className="ach-more">+{more}</span>}
    </div>
  );
}

function Mosaic({ slides }: { slides: Slide[] }) {
  const visual = slides.filter((s) => s.type !== "doc");
  if (!visual.length) return null;
  const imgs = visual.filter((s) => s.type === "image");
  const vids = visual.filter((s) => s.type === "video");
  const tiles = imgs.length && vids.length ? [imgs[0], vids[0], ...imgs.slice(1, 2)] : visual.slice(0, 3);
  const extra = visual.length - tiles.length;
  return (
    <div className={`ach-mosaic m${tiles.length}`}>
      {tiles.map((s, i) => (
        <Tile key={s.url} s={s} more={i === tiles.length - 1 ? extra : 0} />
      ))}
    </div>
  );
}

function Badges({ a }: { a: Achievement }) {
  const items = [
    a.videos > 0 && `${a.videos} video${a.videos > 1 ? "s" : ""}`,
    a.images > 0 && `${a.images} photo${a.images > 1 ? "s" : ""}`,
    a.docs > 0 && `${a.docs} document${a.docs > 1 ? "s" : ""}`,
    a.links.length > 0 && "press & links",
  ].filter(Boolean) as string[];
  if (!items.length) return null;
  return (
    <ul className="ach-badges">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

function Card({ a, index, onOpen }: { a: Achievement; index: number; onOpen: (a: Achievement) => void }) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const hasVisual = a.images + a.videos > 0;
  const spotlight = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const interactive = a.openable
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": `Open ${a.title}`,
        onClick: () => onOpen(a),
        onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen(a);
          }
        },
      }
    : {};

  return (
    <article
      ref={ref}
      className={`ach-card ${a.variant}${a.openable ? " is-openable" : ""}${seen ? " is-in" : ""}`}
      style={{ "--i": index } as CSSProperties}
      onMouseMove={spotlight}
      {...interactive}
    >
      {hasVisual && (
        <div className="ach-media">
          <Mosaic slides={a.slides} />
        </div>
      )}
      <div className="ach-body">
        <p className="ach-meta">
          {[a.kind, a.issuer, a.issued].filter(Boolean).join("  ·  ")}
        </p>
        <h3>{a.title}</h3>
        {a.body && <p className="ach-desc">{a.body}</p>}
        <div className="ach-foot">
          <Badges a={a} />
          {a.openable && (
            <span className="ach-open">{hasVisual ? "Open gallery" : "Read more"} ↗</span>
          )}
        </div>
      </div>
    </article>
  );
}

function Modal({ a, onClose }: { a: Achievement; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const n = a.slides.length;
  const cur = a.slides[i];

  const go = useCallback(
    (d: number) => {
      setPlaying(false);
      setI((v) => (v + d + n) % n);
    },
    [n]
  );

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (n > 1 && e.key === "ArrowRight") go(1);
      if (n > 1 && e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, go, n]);

  const embed = cur?.type === "video" ? embedUrl(cur.url) : null;

  return (
    <div
      className="ach-modal"
      role="dialog"
      aria-modal="true"
      aria-label={a.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`ach-modal-card${n ? "" : " is-text"}`}>
        {n > 0 && (
          <div className="ach-viewer">
            <div className="ach-stage">
              {cur.type === "image" && <img key={cur.url} src={cur.url} alt={cur.label || a.title} />}

              {cur.type === "video" &&
                (FILE_VIDEO.test(cur.url) ? (
                  <video key={cur.url} src={cur.url} controls preload="metadata" />
                ) : playing && embed ? (
                  <iframe
                    key={cur.url}
                    src={embed}
                    title={cur.label || a.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    className="ach-poster"
                    style={cur.thumb ? { backgroundImage: `url(${cur.thumb})` } : undefined}
                    onClick={() => (embed ? setPlaying(true) : window.open(cur.url, "_blank", "noreferrer"))}
                    aria-label="Play video"
                  >
                    <span className="ach-play is-large" aria-hidden="true" />
                  </button>
                ))}

              {cur.type === "doc" && (
                <a className="ach-docview" href={cur.url} target="_blank" rel="noreferrer">
                  <span aria-hidden="true">▤</span>
                  <strong>{cur.label || "Open document"}</strong>
                  <small>Opens in a new tab ↗</small>
                </a>
              )}

              {n > 1 && (
                <>
                  <button type="button" className="ach-nav prev" onClick={() => go(-1)} aria-label="Previous">
                    ‹
                  </button>
                  <button type="button" className="ach-nav next" onClick={() => go(1)} aria-label="Next">
                    ›
                  </button>
                  <span className="ach-count">
                    {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
                  </span>
                </>
              )}
            </div>

            {n > 1 && (
              <div className="ach-thumbs" role="tablist" aria-label="Gallery">
                {a.slides.map((s, k) => (
                  <button
                    key={s.url}
                    type="button"
                    role="tab"
                    aria-selected={k === i}
                    className={k === i ? "is-active" : ""}
                    onClick={() => {
                      setPlaying(false);
                      setI(k);
                    }}
                  >
                    <Tile s={s} />
                  </button>
                ))}
              </div>
            )}
            {cur?.caption && <p className="ach-caption">{cur.caption}</p>}
          </div>
        )}

        <div className="ach-info">
          <button ref={closeRef} type="button" className="ach-close" onClick={onClose}>
            Close ×
          </button>
          <p className="ach-meta">
            {[a.year, a.kind || "Achievement"].filter(Boolean).join("  ·  ")}
          </p>
          <h3>{a.title}</h3>
          {(a.issuer || a.issued) && (
            <p className="ach-issuer">{[a.issuer, a.issued].filter(Boolean).join("  ·  ")}</p>
          )}
          {a.body && <p className="ach-fulltext">{a.body}</p>}
          {a.links.length > 0 && (
            <div className="ach-links">
              {a.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                  {l.label} ↗
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const LIMIT = 8;

export default function AchievementsSection({ items }: { items: any[] }) {
  const all = items.map(normalize);
  const years = Array.from(new Set(all.map((a) => a.year)));
  const [year, setYear] = useState("ALL");
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState<Achievement | null>(null);
  const [ready, setReady] = useState(false);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => setReady(true), []);

  const filtered = year === "ALL" ? all : all.filter((a) => a.year === year);
  const shown = year === "ALL" && !expanded ? filtered.slice(0, LIMIT) : filtered;

  const groups: [string, Achievement[]][] = [];
  shown.forEach((a) => {
    const g = groups.find(([y]) => y === a.year);
    if (g) g[1].push(a);
    else groups.push([a.year, [a]]);
  });

  return (
    <section className={`ach${ready ? " ach-ready" : ""}`} id="journey">
      <div className="section-shell">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE JOURNEY / 04</p>
            <h2>
              From first experiments
              <br />
              <em>to systems in the real world.</em>
            </h2>
          </div>
          <p className="heading-aside">
            A record of the work, the people, the recognition and the moments that shaped the builder behind it.
          </p>
        </div>

        <div className="ach-chips" role="group" aria-label="Filter by year">
          {["ALL", ...years].map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={year === y}
              className={year === y ? "is-active" : ""}
              onClick={() => {
                setYear(y);
                setExpanded(false);
              }}
            >
              {y === "ALL" ? "All years" : y}
            </button>
          ))}
        </div>

        <div className="ach-timeline">
          {groups.map(([y, list]) => (
            <div className="ach-group" key={y}>
              <div className="ach-year">
                <b>{y}</b>
                <small>
                  {list.length} milestone{list.length > 1 ? "s" : ""}
                </small>
              </div>
              <div className="ach-grid">
                {list.map((a, k) => (
                  <Card key={a.key} a={a} index={k} onOpen={setOpen} />
                ))}
              </div>
            </div>
          ))}
        </div>

        {year === "ALL" && all.length > LIMIT && (
          <button type="button" className="ach-showmore" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? "Show fewer" : `Show ${all.length - LIMIT} more milestones`}
            <span aria-hidden="true">{expanded ? "↑" : "↓"}</span>
          </button>
        )}

        <p className="ach-hint">Open a card to see its story, photos, videos and press coverage.</p>
      </div>

      {open && <Modal a={open} onClose={close} />}
    </section>
  );
}
