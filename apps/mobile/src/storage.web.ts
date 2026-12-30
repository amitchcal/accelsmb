/** Only for previewing the app in a browser during tests. The real website uses protected cookies instead. */
export const read = async (key: string) => sessionStorage.getItem(key);
export const write = async (key: string, value: string) => sessionStorage.setItem(key, value);
export const remove = async (key: string) => sessionStorage.removeItem(key);
