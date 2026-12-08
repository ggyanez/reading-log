import AutoSync from "@/components/AutoSync";
import LibraryView from "@/components/LibraryView";
import { getBooks, getSettings } from "@/lib/data";
import { IS_DEMO } from "@/lib/demo";

export default async function BibliotecaPage() {
  const [books, settings] = await Promise.all([getBooks(), getSettings()]);

  return (
    <div className="space-y-6">
      {!IS_DEMO && <AutoSync lastSyncAt={settings.lastSyncAt} />}
      <h1 className="font-serif text-3xl font-semibold">Biblioteca</h1>
      <LibraryView books={books} />
    </div>
  );
}
