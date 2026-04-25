import React, { useEffect, useState } from "react";
import { client } from "../api/client";
import type { Repo } from "../api/client";

const mockPosts = [
  {
    id: 1,
    author: "John Doe",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=John",
    content: "Just finished an amazing project! cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd ",
    timestamp: "2 hours ago",
    likes: 42,
    comments: 8,
  },
  {
    id: 2,
    author: "Jane Smith",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Jane",
    content: "Learning TypeScript has been game-changing",
    timestamp: "4 hours ago",
    likes: 156,
    comments: 23,
  },
  {
    id: 3,
    author: "Alex Chen",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex",
    content: "React 18 features are incredible",
    timestamp: "1 day ago",
    likes: 89,
    comments: 15,
  },
  {
    id: 4,
    author: "John Doe",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=John",
    content: "Just finished an amazing project! cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd cshcwsdfghcwidg isdhfshdcshcwsdfghcwidgisdhfshdcshcwsdfghcwidgi sdhfshd ",
    timestamp: "2 hours ago",
    likes: 42,
    comments: 8,
  },
  {
    id: 5,
    author: "Jane Smith",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Jane",
    content: "Learning TypeScript has been game-changing",
    timestamp: "4 hours ago",
    likes: 156,
    comments: 23,
  },
  {
    id: 6,
    author: "Alex Chen",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex",
    content: "React 18 features are incredible",
    timestamp: "1 day ago",
    likes: 89,
    comments: 15,
  },
];
function HomePage() {
  const [_expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [liked, setLiked] = useState<Record<number, boolean>>({});
  const [repos, setRepos] = useState<Repo[]>([]);
  const [reposLoading, setReposLoading] = useState<boolean>(true);
  const [reposError, setReposError] = useState<string | null>(null);
  const [localLikes, setLocalLikes] = useState<Record<number, number>>(
    Object.fromEntries(mockPosts.map((p) => [p.id, p.likes]))
  );

  const toggleExpand = (id: number) => setExpanded((s) => ({ ...s, [id]: !s[id] }));
  const toggleLike = (id: number) => {
    setLiked((s) => ({ ...s, [id]: !s[id] }));
    setLocalLikes((l) => ({ ...l, [id]: l[id] + (liked[id] ? -1 : 1) }));
  };

  useEffect(() => {
    let active = true;
    async function loadRepos() {
      setReposLoading(true);
      setReposError(null);
      try {
        const data = await client.listRepos();
        if (active) {
          setRepos(data.slice(0, 8));
        }
      } catch (err) {
        if (active) {
          setReposError(err instanceof Error ? err.message : "Failed to load repositories");
        }
      } finally {
        if (active) {
          setReposLoading(false);
        }
      }
    }

    loadRepos();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="p-5 h-full w-full flex flex-row gap-4">

      {/* Sidebar */}
      <aside className="w-64 bg-[#1f1f1f] text-gray-200 p-4 shrink-0">
        <h3 className="text-lg font-semibold mb-3">Recent Repos</h3>
        {reposLoading && <div className="text-sm text-gray-400">Loading repositories...</div>}
        {reposError && <div className="text-sm text-red-400">{reposError}</div>}
        {!reposLoading && !reposError && (
          <ul className="space-y-3">
            {repos.map((repo) => (
              <li key={repo.repoId} className="flex items-start space-x-3">
                <div className="w-8 h-8 bg-gray-800 flex items-center justify-center text-sm">R</div>
                <div>
                  <div className="font-medium">{repo.name}</div>
                  <div className="text-xs text-gray-400 break-all">{repo.repoId}</div>
                  <div className="text-xs text-gray-500">Version {repo.version}</div>
                </div>
              </li>
            ))}
            {!repos.length && <li className="text-sm text-gray-500">No repositories yet.</li>}
          </ul>
        )}

        <div className="mt-6 border-t border-[#2b2b2b] pt-4">
          <h4 className="text-sm font-semibold mb-2">Quick Links</h4>
          <ul className="text-sm text-gray-400 space-y-2">
            <li className="cursor-pointer hover:text-white">New Repository</li>
            <li className="cursor-pointer hover:text-white">Starred</li>
            <li className="cursor-pointer hover:text-white">Settings</li>
          </ul>
        </div>
      </aside>

      {/* Feed */}
      <main className="flex-1 h-full overflow-y-auto">
        {mockPosts.map((post) => {
          return (
            <article
              key={post.id}
              className="bg-[#181818] p-4 mb-4 hover:ring-gray-700 transition-shadow relative"
            >
              <div className="flex items-start mb-3">
                <img
                  src={post.avatar}
                  alt={post.author}
                  className="w-12 h-12 mr-4 flex-shrink-0"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-100 font-semibold">{post.author}</p>
                      <p className="text-xs text-gray-400">{post.timestamp}</p>
                    </div>
                    <div className="text-xs text-gray-500">#{post.id}</div>
                  </div>

                  <div className={`text-white mt-3 text-sm leading-6`}>
                    <div>{post.content}</div>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center space-x-4 text-sm text-gray-400">
                      <button onClick={() => toggleLike(post.id)} className="flex items-center space-x-2 hover:text-white">
                        <span>{liked[post.id] ? "💙" : "👍"}</span>
                        <span>{localLikes[post.id]}</span>
                      </button>
                      <div className="flex items-center space-x-2">
                        <span>💬</span>
                        <span>{post.comments}</span>
                      </div>
                    </div>

                    <div>
                      <button
                        className="text-sm text-gray-400 hover:text-white"
                        onClick={() => toggleExpand(post.id)}
                      >
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        <div className="h-10" />
      </main>
    </div>
  );
}

export default HomePage