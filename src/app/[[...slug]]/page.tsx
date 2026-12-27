import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { TAB_TITLES, isKnownPath, tabFromPath } from '@/lib/routes';

type Props = { params: Promise<{ slug?: string[] }> };

const pathOf = (slug?: string[]) => '/' + (slug ?? []).join('/');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const path = pathOf(slug);
  if (!isKnownPath(path)) return {};
  return { title: TAB_TITLES[tabFromPath(path)] };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!isKnownPath(pathOf(slug))) notFound();
  return <AppShell />;
}
