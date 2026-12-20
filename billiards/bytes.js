// In the built game a model is inside the page as a data: address, so nothing is loaded.
export async function bytesOf(address) {
  if (!address.startsWith('data:')) return (await fetch(address)).arrayBuffer();
  return Uint8Array.from(atob(address.slice(address.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
}
