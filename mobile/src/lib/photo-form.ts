import { File } from 'expo-file-system';

export async function photoForm(uri: string): Promise<FormData> {
  const form = new FormData();
  // Expo's fetch reads the bytes straight from the file object.
  form.append('photo', new File(uri) as unknown as Blob);
  return form;
}
