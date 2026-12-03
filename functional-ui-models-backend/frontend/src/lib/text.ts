/** "an audio", "an image", "a video". (Round 4 bug: hard-wired "an" for images only, so "a audio".) */
export const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");
