import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** O texto vem da IA: imagens externas ficam de fora e links abrem em outra aba. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose prose-slate max-w-none dark:prose-invert">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={["img"]}
        components={{
          a: ({ node: _node, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer nofollow" />
          ),
          table: ({ node: _node, ...props }) => (
            <div className="overflow-x-auto" tabIndex={0}>
              <table {...props} />
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
