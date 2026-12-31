import { error } from '@sveltejs/kit';

/** 使いすぎなら、429 で断る。上限は `cloudflare.config.ts`。`key` は数えるためだけに使い、保存しない。 */
export async function guard(limiter: RateLimit, key: string): Promise<void> {
	const { success } = await limiter.limit({ key });
	if (!success) error(429, '使いすぎです。1 分ほど待ってから、もう一度お試しください');
}
