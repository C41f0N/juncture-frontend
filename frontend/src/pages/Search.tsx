import { useState } from "react";
import type { FormEvent } from "react";
import { client } from "../api/client";
import type { Repo } from "../api/client";

function SearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Repo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) {
      setResults([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const repos = await client.searchRepos(query.trim());
      setResults(repos);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-6 text-white h-full overflow-y-auto bg-black">
      <h1 className="text-2xl font-semibold mb-4">Search Repositories</h1>
      <p className="text-sm text-gray-400 mb-4 break-all">Identity: {client.getPublicKey()}</p>

      <form onSubmit={onSearch} className="flex gap-3 mb-6">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by repo name"
          className="flex-1 bg-[#1b1b1b] border border-[#2c2c2c] px-3 py-2 outline-none"
        />
        <button
          type="submit"
          className="bg-white text-black px-4 py-2"
          disabled={loading}
        >
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <div className="text-red-400 mb-4">{error}</div>}

      <div className="space-y-3">
        {results.map((repo) => (
          <div key={repo.repoId} className="p-4 bg-[#181818] border border-[#2a2a2a]">
            <div className="font-medium">{repo.name}</div>
            <div className="text-xs text-gray-400 break-all">repoId: {repo.repoId}</div>
            <div className="text-xs text-gray-400 break-all">owner: {repo.ownerPublicKey}</div>
            <div className="text-xs text-gray-400">version: {repo.version}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default SearchPage;