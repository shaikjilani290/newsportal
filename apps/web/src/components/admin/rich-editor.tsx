'use client';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Heading2, Heading3, Quote, Link2, ImageIcon, Undo2, Redo2, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

function ToolbarButton({ active, onClick, title, children }: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return <button type="button" title={title} aria-label={title} onClick={onClick} className={cn('rounded p-1.5 text-neutral-600 hover:bg-neutral-200', active && 'bg-neutral-800 text-white hover:bg-neutral-800')}>{children}</button>;
}
function Toolbar({ editor }: { editor: Editor }) {
  function link() {
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('లింక్ URL', previous ?? 'https://');
    if (url === null) return;
    if (!url) { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }
  function image() {
    const url = window.prompt('చిత్రం URL (మీడియా లైబ్రరీ నుంచి కూడా ఉపయోగించవచ్చు)');
    if (url) editor.chain().focus().setImage({ src: url }).run();
  }
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-line bg-[#faf7f0] p-2">
      <ToolbarButton title="బోల్డ్" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16} /></ToolbarButton>
      <ToolbarButton title="ఇటాలిక్" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16} /></ToolbarButton>
      <ToolbarButton title="హెడింగ్ 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></ToolbarButton>
      <ToolbarButton title="హెడింగ్ 3" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title="బుల్లెట్ జాబితా" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></ToolbarButton>
      <ToolbarButton title="నంబర్ జాబితా" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></ToolbarButton>
      <ToolbarButton title="కోట్" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={16} /></ToolbarButton>
      <ToolbarButton title="గీత" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title="లింక్" active={editor.isActive('link')} onClick={link}><Link2 size={16} /></ToolbarButton>
      <ToolbarButton title="చిత్రం" onClick={image}><ImageIcon size={16} /></ToolbarButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <ToolbarButton title="వెనక్కి" onClick={() => editor.chain().focus().undo().run()}><Undo2 size={16} /></ToolbarButton>
      <ToolbarButton title="ముందుకి" onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16} /></ToolbarButton>
    </div>
  );
}
export default function RichEditor({ value, onChange, placeholder = 'వార్తను ఇక్కడ రాయండి...' }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }), Image, Placeholder.configure({ placeholder })],
    content: value || '<p></p>',
    editorProps: { attributes: { class: 'prose-news min-h-[380px] px-4 py-3 outline-none' } },
    onUpdate: ({ editor: instance }) => onChange(instance.getHTML()),
  });
  if (!editor) return <div className="skeleton h-64 rounded" />;
  return <div className="overflow-hidden rounded border border-line bg-white"><Toolbar editor={editor} /><EditorContent editor={editor} /></div>;
}
