import { useState, useEffect } from "react";
import { client } from "../api/client";
import type { GitCommit, GitFile } from "../api/client";

function RepoDetailPage({ repoId }: { repoId: string }) {
    const [tree, setTree] = useState<string[]>([]);
    const [log, setLog] = useState<GitCommit[]>([]);
    const [selectedFile, setSelectedFile] = useState<string | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const [fileContent, setFileContent] = useState<string>("");
    const [editContent, setEditContent] = useState<string>("");
    const [commitMessage, setCommitMessage] = useState("");
    const [status, setStatus] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [newFilePath, setNewFilePath] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadRepoData();
    }, [repoId]);

    async function loadRepoData() {
        setLoading(true);
        try {
            const [treeData, logData] = await Promise.all([
                client.getTree(repoId),
                client.getLog(repoId),
            ]);
            setTree(treeData);
            setLog(logData);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load repo");
        } finally {
            setLoading(false);
        }
    }

    async function loadFile(path: string) {
        try {
            const file = await client.getFile(repoId, path);
            setSelectedFile(path);
            setFileContent(file.content);
            setEditContent(file.content);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load file");
        }
    }

    async function commitChanges() {
        if (!commitMessage.trim()) {
            setError("Commit message required");
            return;
        }

        const files: GitFile[] = [];

        // edited file
        if (selectedFile) {
            files.push({ path: selectedFile, content: editContent });
        }

        // new file
        if (newFilePath.trim()) {
            files.push({ path: newFilePath.trim(), content: editContent });
        }

        if (!files.length) {
            setError("No changes to commit");
            return;
        }

        setError(null);
        setStatus("Committing...");
        try {
            const result = await client.pushFiles(repoId, files, commitMessage);
            setStatus(`Committed: ${result.sha.slice(0, 8)}`);
            setCommitMessage("");
            setNewFilePath("");
            await loadRepoData();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Commit failed");
            setStatus(null);
        }
    }

    if (loading) return <div className="text-gray-400 p-6">Loading...</div>;

    return (
        <div className="flex h-full text-white bg-black">
            {/* File tree */}
            <aside className="w-56 bg-[#1a1a1a] border-r border-[#2b2b2b] p-4 overflow-y-auto shrink-0">
                <div className="text-xs text-gray-400 mb-3 uppercase tracking-wider">Files</div>
                {tree.length === 0 && (
                    <div className="text-xs text-gray-500">No files yet</div>
                )}
                {tree.map((file) => (
                    <div
                        key={file}
                        onClick={() => loadFile(file)}
                        className={`text-sm py-1 px-2 cursor-pointer rounded truncate ${
                            selectedFile === file
                                ? "bg-[#2a2a2a] text-white"
                                : "text-gray-400 hover:text-white"
                        }`}
                    >
                        {file}
                    </div>
                ))}
            </aside>

            {/* Editor */}
            <div className="flex-1 flex flex-col overflow-hidden">
                <div className="border-b border-[#2b2b2b] px-4 py-2 text-sm text-gray-400 flex items-center justify-between">
                    <span>{selectedFile || "Select a file"}</span>
                    <input
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="or new file path e.g. src/index.js"
                        className="bg-[#111] border border-[#2b2b2b] px-2 py-1 text-xs w-64 outline-none"
                    />
                </div>

                <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="flex-1 bg-[#111] text-gray-200 font-mono text-sm p-4 outline-none resize-none"
                    placeholder="File content..."
                />

                <div className="border-t border-[#2b2b2b] p-3 flex gap-3 items-center">
                    <input
                        value={commitMessage}
                        onChange={(e) => setCommitMessage(e.target.value)}
                        placeholder="Commit message"
                        className="flex-1 bg-[#111] border border-[#2b2b2b] px-3 py-1.5 text-sm outline-none"
                    />
                    <button
                        onClick={commitChanges}
                        className="bg-white text-black px-4 py-1.5 text-sm"
                    >
                        Commit
                    </button>
                </div>

                {status && <div className="px-4 py-2 text-green-400 text-xs">{status}</div>}
                {error && <div className="px-4 py-2 text-red-400 text-xs">{error}</div>}
            </div>

            {/* Commit log */}
            <aside className="w-64 bg-[#1a1a1a] border-l border-[#2b2b2b] p-4 overflow-y-auto shrink-0">
                <div className="text-xs text-gray-400 mb-3 uppercase tracking-wider">Commits</div>
                {log.length === 0 && (
                    <div className="text-xs text-gray-500">No commits yet</div>
                )}
                {log.map((commit) => (
                    <div key={commit.sha} className="mb-3 border-b border-[#2b2b2b] pb-3">
                        <div className="text-xs font-mono text-gray-400">{commit.sha.slice(0, 8)}</div>
                        <div className="text-sm text-white mt-1">{commit.message}</div>
                        <div className="text-xs text-gray-500 mt-1">
                            {new Date(commit.timestamp * 1000).toLocaleDateString()}
                        </div>
                    </div>
                ))}
            </aside>
        </div>
    );
}

export default RepoDetailPage;