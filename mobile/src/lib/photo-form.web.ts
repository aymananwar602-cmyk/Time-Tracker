/** Browser preview only. */
export async function photoForm(uri: string): Promise<FormData> {
  const form = new FormData();
  form.append('photo', await (await fetch(uri)).blob(), 'photo.jpg');
  return form;
}
