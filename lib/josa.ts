/** 낱말 뒤에 받침에 맞는 "은"/"는". 한글이 아닌 글자로 끝나면 "는" */
export function withTopic(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (c >= 0 && c < 11172 && c % 28 ? "은" : "는");
}
