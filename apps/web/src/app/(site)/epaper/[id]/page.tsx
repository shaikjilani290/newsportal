import type { Metadata } from 'next';
import { EpaperViewer } from '@/components/epaper-viewer';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ఈ-పేపర్ చదవండి' };
export default function EpaperPage({ params }: { params: { id: string } }) { return <EpaperViewer id={params.id} />; }
