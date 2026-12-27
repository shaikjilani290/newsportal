import type { Metadata } from 'next';
import { BookmarksList } from '@/components/mobile/bookmarks-list';

export const metadata: Metadata = { title: 'సేవ్ చేసిన వార్తలు' };

export default function BookmarksPage() {
  return <BookmarksList />;
}
