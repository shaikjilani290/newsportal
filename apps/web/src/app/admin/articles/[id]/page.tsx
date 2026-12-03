import { ArticleForm } from '@/components/admin/article-form';
export default function EditArticlePage({ params }: { params: { id: string } }) { return <ArticleForm id={params.id} />; }
