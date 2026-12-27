'use client';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Heading2, Heading3, Quote, Link2, ImageIcon, Undo2, Redo2, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';

function ToolbarButton({ active, onClick, title, children }: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return <button type="button" title={title} aria-label={title} onClick={onClick} className={cn('rounded p-1.5 text-neutral-600 hover:bg-neutral-200', active && 'bg-neutral-800 text-white hover:bg-neutral-800')}>{children}</button>;
}
function Toolbar({ editor }: { editor: Editor }) {
  const { t } = useI18n();
  function link() {
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt(t('editor.linkUrl'), previous ?? 'https://');
    if (url === null) return;
    if (!url) { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }
  function image() {
    const url = window.prompt(t('editor.imageUrl'));
    if (url) editor.chain().focus().setImage({ src: url }).run();
  }
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-line bg-[#faf7f0] p-2">
      <ToolbarButton title={t('editor.bold')} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.italic')} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.heading2')} active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.heading3')} active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title={t('editor.bulletList')} active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.orderedList')} active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.quote')} active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.hr')} onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title={t('editor.link')} active={editor.isActive('link')} onClick={link}><Link2 size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.image')} onClick={image}><ImageIcon size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title={t('editor.undo')} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={16} /></ToolbarButton>
      <ToolbarButton title={t('editor.redo')} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16} /></ToolbarButton>
    </div>
  );
}
export default function RichEditor({ value, onChange, placeholder }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  const { t } = useI18n();
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }), Image, Placeholder.configure({ placeholder: placeholder ?? t('editor.placeholder') })],
    content: value || '<p></p>',
    editorProps: { attributes: { class: 'prose-news min-h-[380px] px-4 py-3 outline-none' } },
    onUpdate: ({ editor: instance }) => onChange(instance.getHTML()),
  });
  if (!editor) return <div className="skeleton h-64 rounded" />;
  return <div className="overflow-hidden rounded border border-line bg-white"><Toolbar editor={editor} /><EditorContent editor={editor} /></div>;
}
