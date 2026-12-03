import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/login-form';

export const metadata: Metadata = { title: 'లాగిన్' };
export default function LoginPage() {
  return <AuthShell title="లాగిన్" subtitle="మీ న్యూస్‌రూమ్ లేదా రీడర్ ఖాతాలోకి ప్రవేశించండి." footer={<>ఖాతా లేదా? <a className="font-bold text-brand" href="/register">నమోదు చేసుకోండి</a></>}><LoginForm /></AuthShell>;
}
