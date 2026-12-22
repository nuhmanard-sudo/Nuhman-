/** Asks for files. Must run inside a tap. */
export function chooseFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.style.cssText = 'position:fixed;left:-99px;opacity:0';
    document.body.append(i);
    const end = (f: File[]) => { i.remove(); ok(f); };
    i.onchange = () => end([...(i.files ?? [])]);
    i.addEventListener('cancel', () => end([]));
    i.click();
  });
}
