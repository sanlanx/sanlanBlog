"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Lock,
  Quote,
} from "lucide-react";

export interface RichTextEditorHandle {
  insertImage: (url: string) => void;
  getContent: () => string;
}

interface EditorProps {
  title: string;
  setTitle: (val: string) => void;
  initialContent?: string;
  onOpenImageTool: () => void;
  isTitleLocked?: boolean;
  onChange?: () => void;
}

type SelectionRange = {
  start: number;
  end: number;
};

const markdownHelp = [
  "# 一级标题",
  "## 二级标题",
  "**粗体**  *斜体*  `行内代码`",
  "- 无序列表    1. 有序列表    - [ ] 任务",
  "> 引用",
  "```ts",
  "console.log('code');",
  "```",
].join("\n");

const RichTextEditor = forwardRef<RichTextEditorHandle, EditorProps>(
  (
    {
      title,
      setTitle,
      initialContent = "",
      onOpenImageTool,
      isTitleLocked,
      onChange,
    },
    ref,
  ) => {
    const [content, setContent] = useState(initialContent);
    const loadedContentRef = useRef<string | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
      if (loadedContentRef.current === initialContent) return;
      setContent(initialContent);
      loadedContentRef.current = initialContent;
    }, [initialContent]);

    const updateContent = (next: string, nextSelection?: SelectionRange) => {
      setContent(next);
      onChange?.();

      if (nextSelection) {
        requestAnimationFrame(() => {
          textareaRef.current?.focus();
          textareaRef.current?.setSelectionRange(nextSelection.start, nextSelection.end);
        });
      }
    };

    const getSelection = () => {
      const el = textareaRef.current;
      if (!el) return { start: 0, end: 0, selected: "" };

      return {
        start: el.selectionStart,
        end: el.selectionEnd,
        selected: content.slice(el.selectionStart, el.selectionEnd),
      };
    };

    const replaceSelection = (replacement: string, selectOffset = replacement.length) => {
      const { start, end } = getSelection();
      const next = content.slice(0, start) + replacement + content.slice(end);
      updateContent(next, {
        start: start + selectOffset,
        end: start + selectOffset,
      });
    };

    const wrapSelection = (before: string, after = before, placeholder = "文本") => {
      const { start, end, selected } = getSelection();
      const text = selected || placeholder;
      const next = content.slice(0, start) + before + text + after + content.slice(end);
      const selectionStart = start + before.length;
      updateContent(next, {
        start: selectionStart,
        end: selectionStart + text.length,
      });
    };

    const prefixCurrentLines = (prefix: string) => {
      const { start, end } = getSelection();
      const lineStart = content.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const lineEndIndex = content.indexOf("\n", end);
      const lineEnd = lineEndIndex === -1 ? content.length : lineEndIndex;
      const block = content.slice(lineStart, lineEnd);
      const nextBlock = block
        .split("\n")
        .map((line) => (line.startsWith(prefix) ? line.slice(prefix.length) : `${prefix}${line}`))
        .join("\n");
      const next = content.slice(0, lineStart) + nextBlock + content.slice(lineEnd);
      updateContent(next, {
        start: start + prefix.length,
        end: end + (nextBlock.length - block.length),
      });
    };

    const insertBlock = (block: string) => {
      const { start } = getSelection();
      const needsLeadingBreak = start > 0 && content[start - 1] !== "\n";
      const insertion = `${needsLeadingBreak ? "\n\n" : ""}${block}`;
      replaceSelection(insertion);
    };

    const insertLink = () => {
      const url = window.prompt("请输入链接地址:");
      if (!url) return;
      const safeUrl = /^https?:\/\//.test(url) ? url : `https://${url}`;
      const { selected } = getSelection();
      replaceSelection(`[${selected || "链接文本"}](${safeUrl})`);
    };

    useImperativeHandle(
      ref,
      () => ({
        insertImage: (url: string) => {
          const el = textareaRef.current;
          const start = el?.selectionStart ?? content.length;
          const end = el?.selectionEnd ?? content.length;
          const markdownImage = `![image](${url})`;
          const next = content.slice(0, start) + markdownImage + content.slice(end);

          setContent(next);
          onChange?.();

          requestAnimationFrame(() => {
            textareaRef.current?.focus();
            const cursor = start + markdownImage.length;
            textareaRef.current?.setSelectionRange(cursor, cursor);
          });
        },
        getContent: () => content,
      }),
      [content, onChange],
    );

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!event.ctrlKey && !event.metaKey) return;

      if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        wrapSelection("**", "**");
      }

      if (event.key.toLowerCase() === "i") {
        event.preventDefault();
        wrapSelection("*", "*");
      }
    };

    const Btn = ({
      onClick,
      children,
      title,
    }: {
      onClick: () => void;
      children: React.ReactNode;
      title: string;
    }) => (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors"
      >
        {children}
      </button>
    );

    return (
      <div className="flex flex-col h-full w-full min-h-0 bg-transparent relative">
        <div className="shrink-0 px-12 pt-14 pb-4 flex items-center gap-4">
          <input
            type="text"
            value={title}
            onChange={(e) => !isTitleLocked && setTitle(e.target.value)}
            readOnly={isTitleLocked}
            placeholder="文章大标题..."
            className={`flex-1 text-5xl font-black bg-transparent border-none outline-none transition-all tracking-tighter ${
              isTitleLocked
                ? "text-slate-400 dark:text-slate-600 cursor-default select-none"
                : "text-slate-900 dark:text-white placeholder:text-slate-200 dark:placeholder:text-slate-800"
            }`}
          />
          {isTitleLocked && (
            <div className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center gap-2 text-slate-400 border border-slate-200 dark:border-slate-700">
              <Lock size={16} />
              <span className="text-[10px] font-black uppercase tracking-widest">System Locked</span>
            </div>
          )}
        </div>

        <div className="shrink-0 px-8 py-2.5 border-y border-white/20 dark:border-white/10 flex flex-wrap items-center gap-1.5 bg-white/10 dark:bg-black/20 backdrop-blur-md">
          <div className="flex items-center gap-1">
            <Btn onClick={() => prefixCurrentLines("# ")} title="一级标题">
              <Heading1 size={17} />
            </Btn>
            <Btn onClick={() => prefixCurrentLines("## ")} title="二级标题">
              <Heading2 size={17} />
            </Btn>
            <Btn onClick={() => prefixCurrentLines("### ")} title="三级标题">
              <Heading3 size={17} />
            </Btn>
          </div>
          <div className="w-px h-6 bg-slate-400/20 mx-1" />
          <div className="flex items-center gap-1">
            <Btn onClick={() => wrapSelection("**", "**")} title="粗体">
              <Bold size={16} />
            </Btn>
            <Btn onClick={() => wrapSelection("*", "*")} title="斜体">
              <Italic size={16} />
            </Btn>
            <Btn onClick={() => wrapSelection("`", "`", "code")} title="行内代码">
              <Code2 size={16} />
            </Btn>
            <Btn onClick={() => insertBlock("```ts\n\n```")} title="代码块">
              <Code2 size={16} className="text-indigo-500" />
            </Btn>
          </div>
          <div className="w-px h-6 bg-slate-400/20 mx-1" />
          <div className="flex items-center gap-1">
            <Btn onClick={() => prefixCurrentLines("- ")} title="无序列表">
              <List size={16} />
            </Btn>
            <Btn onClick={() => prefixCurrentLines("1. ")} title="有序列表">
              <ListOrdered size={16} />
            </Btn>
            <Btn onClick={() => prefixCurrentLines("- [ ] ")} title="任务列表">
              <ListTodo size={16} />
            </Btn>
            <Btn onClick={() => prefixCurrentLines("> ")} title="引用">
              <Quote size={16} />
            </Btn>
          </div>
          <div className="w-px h-6 bg-slate-400/20 mx-1" />
          <div className="flex items-center gap-1">
            <Btn onClick={insertLink} title="链接">
              <Link2 size={16} />
            </Btn>
            <Btn onClick={onOpenImageTool} title="插入图片">
              <ImageIcon size={16} className="text-indigo-500" />
            </Btn>
          </div>
          <div className="flex-1" />
          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
            Markdown
          </span>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => updateContent(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            placeholder="直接在这里书写 Markdown..."
            className="h-full w-full resize-none bg-white/50 dark:bg-slate-950/30 text-slate-900 dark:text-slate-100 outline-none px-10 py-8 font-mono text-[15px] leading-7 custom-scrollbar border-none"
          />

          <aside className="hidden xl:block border-l border-white/20 dark:border-white/10 bg-white/20 dark:bg-black/20 px-6 py-8 overflow-y-auto custom-scrollbar">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4">
              Markdown 快捷示例
            </h3>
            <pre className="whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400 font-mono bg-white/40 dark:bg-slate-900/50 rounded-2xl p-4 border border-white/30 dark:border-white/10">
              {markdownHelp}
            </pre>
          </aside>
        </div>
      </div>
    );
  },
);

RichTextEditor.displayName = "RichTextEditor";
export default RichTextEditor;
