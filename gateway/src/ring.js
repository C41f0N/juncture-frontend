function hash(input) {
	let h = 0;
	for (let i = 0; i < input.length; i += 1) {
		h = (h << 5) - h + input.charCodeAt(i);
		h |= 0;
	}
	return Math.abs(h);
}

function pickLeaderNode(repoId, nodes) {
	if (!Array.isArray(nodes) || nodes.length === 0) {
		return null;
	}
	const index = hash(repoId) % nodes.length;
	return nodes[index];
}

module.exports = {
	pickLeaderNode,
};
