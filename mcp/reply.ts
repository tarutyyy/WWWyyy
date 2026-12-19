import type { Outcome } from './composition-tools.ts';

/** 結果を、人にも読める文字列と、構造化された値の両方で返す。構造化された値は、オブジェクトでなければならない。 */
export function reply<T extends Record<string, unknown>>(data: T) {
	return {
		content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
		structuredContent: data
	};
}

/** 道具の結果を返す。失敗は、AI Agent が直せるよう、説明つきのエラーにする。 */
export function respond<T extends Record<string, unknown>>(outcome: Outcome<T>) {
	if (outcome.ok) return reply(outcome.value);
	return { content: [{ type: 'text' as const, text: outcome.message }], isError: true };
}
