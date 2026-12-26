import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import "katex/dist/katex.min.css";

// Giữ lại class của code block & công thức toán khi sanitize, đồng thời chặn XSS
const sanitizeSchema: typeof defaultSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["className", /^language-./, "math-inline", "math-display"],
    ],
  },
};

const htmlSanitizeSchema: typeof defaultSchema = {
  ...sanitizeSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "div",
    "span",
    "u",
    "mark",
    "details",
    "summary",
    "figure",
    "figcaption",
    "center",
    "small",
    "sub",
    "sup",
  ],
  attributes: {
    ...sanitizeSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "className", "title"],
    div: [...(defaultSchema.attributes?.div ?? []), "className", "align"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
    img: ["src", "alt", "title", "width", "height", "loading", "className"],
    a: ["href", "title", "target", "rel", "className"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto"],
    src: ["http", "https"],
  },
};

interface MarkdownRendererProps {
  content?: string | null;
  className?: string;
  allowHtml?: boolean;
}

export default function MarkdownRenderer({
  content,
  className = "",
  allowHtml = false,
}: MarkdownRendererProps) {
  if (!content || !content.trim()) {
    return (
      <p className="text-sm italic text-zinc-500 dark:text-zinc-400">
        Chưa có nội dung.
      </p>
    );
  }

  return (
    <div
      className={`markdown-body space-y-3 text-sm leading-relaxed text-slate-800 dark:text-zinc-100 ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        // sanitize LUÔN chạy trước KaTeX; khi allowHtml=true thì parse HTML bằng rehypeRaw trước sanitize (chặn script/on*/javascript:)
        rehypePlugins={
          allowHtml
            ? [rehypeRaw, [rehypeSanitize, htmlSanitizeSchema], rehypeKatex]
            : [[rehypeSanitize, sanitizeSchema], rehypeKatex]
        }
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 border-b border-zinc-200 pb-1 text-xl font-bold text-slate-900 dark:border-zinc-700 dark:text-zinc-100">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-zinc-100">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-zinc-100">{children}</h3>
          ),
          p: ({ children }) => <p className="leading-7">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-6">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-6">{children}</ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-[#1fa6a0] bg-slate-50 py-1.5 pl-4 pr-3 italic text-slate-700 dark:bg-zinc-800/60 dark:text-zinc-300">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0f766e] underline hover:text-[#0d655e] dark:text-teal-400"
            >
              {children}
            </a>
          ),
          img: ({ src, alt }) => (
            <img
              src={src}
              alt={alt ?? ""}
              loading="lazy"
              className="my-3 max-h-[500px] max-w-full rounded-lg border border-zinc-200 object-contain dark:border-zinc-700"
            />
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto">
              <table className="w-full border-collapse border border-zinc-300 text-left text-sm dark:border-zinc-600">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-zinc-100 dark:bg-zinc-800">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border border-zinc-300 px-3 py-2 font-semibold dark:border-zinc-600">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-zinc-300 px-3 py-2 dark:border-zinc-600">
              {children}
            </td>
          ),
          pre: ({ children }) => (
            <pre className="my-3 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100 [&:has(.katex-display)]:bg-transparent [&:has(.katex-display)]:p-0 [&:has(.katex-display)]:text-base [&:has(.katex-display)]:text-inherit">
              {children}
            </pre>
          ),
          code: ({ className: codeClass, children }) => {
            const isBlock = Boolean(codeClass?.includes("language-"));
            return (
              <code
                className={
                  isBlock
                    ? codeClass
                    : "rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                }
              >
                {children}
              </code>
            );
          },
          hr: () => (
            <hr className="my-4 border-zinc-200 dark:border-zinc-700" />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}