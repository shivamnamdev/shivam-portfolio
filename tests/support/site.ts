// The address the tests open. Locally and in the QA jobs it is the dev server on PORT; in the four production nights (SCP-180) run-suite.mjs sets RUN_TARGET_URL.
export const siteBase = (): string => process.env.RUN_TARGET_URL?.replace(/\/$/, '') ?? `http://localhost:${process.env.PORT ?? '3000'}`;
