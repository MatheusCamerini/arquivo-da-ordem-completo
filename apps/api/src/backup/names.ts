/** Só letras, números e espaços; nomes repetidos ganham um número. */
export function namer() {
  const used = new Set<string>();
  return (folder: string, name: string, extension: string) => {
    const clean = name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'sem nome';
    let path = `${folder}/${clean}.${extension}`;
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `${folder}/${clean} ${i}.${extension}`;
    used.add(path.toLowerCase());
    return path;
  };
}
