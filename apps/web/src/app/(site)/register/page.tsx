import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { SignupForm } from '@/components/signup-form';

export const metadata: Metadata = { title: 'మీ పత్రికను ప్రారంభించండి' };
export default function RegisterPage() {
  return <AuthShell title="మీ పత్రికను ప్రారంభించండి" subtitle="14 రోజుల ఉచిత ట్రయల్. క్రెడిట్ కార్డ్ అవసరం లేదు." footer={<>ఇప్పటికే ఖాతా ఉందా? <a className="font-bold text-brand" href="/login">లాగిన్</a></>}><SignupForm /></AuthShell>;
}
