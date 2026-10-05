import { after } from 'next/server';
import { handleBecqi } from '@/lib/becqi/handler';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;
export async function POST(request: Request) { return handleBecqi(request, after); }
