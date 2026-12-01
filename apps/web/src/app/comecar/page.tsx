import { permanentRedirect } from 'next/navigation';

export default function ComecarRedirectPage() {
  permanentRedirect('/signup');
}
