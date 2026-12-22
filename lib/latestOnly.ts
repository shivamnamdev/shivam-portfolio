// Answers can arrive out of order (SCP-172): start() marks a new request as the latest and returns a check that is true only while no newer request has started.
// Use it as: const isLatest = latest.start(); const answer = await fetch(...); if (!isLatest()) return;
export function createLatestOnly() {
  let current = 0;
  return {
    start(): () => boolean {
      const mine = ++current;
      return () => mine === current;
    },
  };
}
