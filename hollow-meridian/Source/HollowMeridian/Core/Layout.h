// Mission 1 greybox, in metres. Shared by the game (which spawns it), the AI (paths and cover)
// and the tests (which prove every objective can be reached).
#pragma once
#include <cmath>
#include <functional>
#include <queue>
#include <utility>
#include <vector>
#include "Ballistics.h"
#include "Weapons.h"

namespace HMCore
{
struct Box
{
	double x, y, z;       // centre of the footprint, and height of the underside
	double sx, sy, sz;
	Surface surface;
	bool loose = false;   // simulated by the physics engine
	bool radar = false;
};
struct Spawn { double x, y; WeaponId weapon; };

constexpr double kMapLength = 180, kMapHalfWidth = 40;
constexpr double kStartX = 6, kStartY = 0;
constexpr double kRadarX = 115, kRadarY = 10, kPlantRadius = 4.5;
constexpr double kExitX = 160, kExitY = -26, kExitRadius = 5;

inline void AddRoom(std::vector<Box>& b, double x, double y, double w, double d, double h, double t, Surface s)
{
	const double door = 2.4, seg = (d - door) / 2;
	b.push_back({x, y - d / 2, 0, w, t, h, s});
	b.push_back({x, y + d / 2, 0, w, t, h, s});
	for (double side : {-1.0, 1.0})
	{
		b.push_back({x + side * w / 2, y - (door + seg) / 2, 0, t, seg, h, s});
		b.push_back({x + side * w / 2, y + (door + seg) / 2, 0, t, seg, h, s});
	}
	b.push_back({x, y, h, w + t, d + t, 0.2, s});
}

inline std::vector<Box> BuildLayout()
{
	std::vector<Box> b;
	const Surface con = Surface::Concrete, bag = Surface::Sandbag, tin = Surface::SheetMetal, wood = Surface::Wood;
	b.push_back({kMapLength / 2, 0, -2, kMapLength + 20, kMapHalfWidth * 2 + 20, 2, Surface::Earth});
	b.push_back({kMapLength / 2, -kMapHalfWidth, 0, kMapLength, 1, 5, con});
	b.push_back({kMapLength / 2, kMapHalfWidth, 0, kMapLength, 1, 5, con});
	b.push_back({0, 0, 0, 1, kMapHalfWidth * 2, 5, con});
	b.push_back({kMapLength, 0, 0, 1, kMapHalfWidth * 2, 5, con});

	// Approach road: a wrecked truck hides the start, then highway barriers.
	b.push_back({11, 0, 0, 2.5, 12, 3, Surface::Steel});
	b.push_back({16, -4, 0, 0.6, 4, 1.15, con});
	b.push_back({22, 6, 0, 0.6, 5, 1.15, con});
	b.push_back({30, -9, 0, 5, 2, 1.5, Surface::Steel});
	b.push_back({34, 3, 0, 0.6, 4, 1.15, con});
	AddRoom(b, 28, 24, 12, 9, 3.2, 0.25, con);
	AddRoom(b, 30, -26, 10, 8, 3, 0.1, wood);

	// Checkpoint.
	b.push_back({46, -6, 0, 0.6, 6, 1.15, bag});
	b.push_back({46, 7, 0, 0.6, 6, 1.15, bag});
	AddRoom(b, 54, 13, 6, 6, 2.8, 0.1, wood);
	b.push_back({55, -10, 0, 6, 2.4, 2.6, con});

	// Container yard.
	AddRoom(b, 70, -14, 12, 5, 2.6, 0.05, tin);
	AddRoom(b, 76, 8, 12, 5, 2.6, 0.05, tin);
	AddRoom(b, 84, -26, 12, 5, 2.6, 0.05, tin);
	b.push_back({84, -3, 0, 0.6, 5, 1.15, con});
	b.push_back({68, 24, 0, 6, 3, 2.6, Surface::Steel});
	for (double i : {0.0, 1.0, 2.0})
	{
		b.push_back({64 + i * 1.3, 1, 0, 1, 1, 1, wood, true});
		b.push_back({90, 18 + i * 1.4, 0, 1, 1, 1, wood, true});
	}

	// Radar compound, with gates on three sides.
	b.push_back({98, -13, 0, 0.4, 18, 3, con});
	b.push_back({98, 20, 0, 0.4, 28, 3, con});
	b.push_back({117, -22, 0, 38, 0.4, 3, con});
	b.push_back({117, 34, 0, 38, 0.4, 3, con});
	b.push_back({136, -9, 0, 0.4, 18, 3, con});
	b.push_back({136, 21, 0, 0.4, 26, 3, con});
	b.push_back({kRadarX, kRadarY, 0, 5, 3, 2.2, Surface::Steel, false, true});
	b.push_back({kRadarX, kRadarY, 2.2, 0.6, 0.6, 2.5, Surface::Steel, false, true});
	b.push_back({kRadarX, kRadarY, 4.7, 0.5, 6, 3, Surface::Steel, false, true});
	b.push_back({106, 2, 0, 0.6, 5, 1.15, bag});
	b.push_back({107, 18, 0, 5, 0.6, 1.15, bag});
	b.push_back({123, 4, 0, 0.6, 5, 1.15, bag});
	b.push_back({124, 14, 0, 0.6, 5, 1.15, bag});
	AddRoom(b, 112, -13, 11, 8, 3, 0.25, con);
	AddRoom(b, 126, 26, 10, 8, 3, 0.25, con);

	// Far side: counterattack route and landing zone.
	b.push_back({146, 5, 0, 0.6, 6, 1.15, con});
	b.push_back({150, 20, 0, 6, 2.4, 2.6, Surface::Steel});
	b.push_back({148, -14, 0, 5, 0.6, 1.15, con});
	b.push_back({164, 6, 0, 0.6, 8, 1.15, con});
	return b;
}

inline const std::vector<Spawn>& CheckpointGarrison()
{
	static const std::vector<Spawn> s = {{48, -6, AK12}, {48, 7, AK12}, {60, 1, PKP}, {59, 18, AK12}};
	return s;
}
inline const std::vector<Spawn>& CompoundGarrison()
{
	static const std::vector<Spawn> s = {{80, -9, AK12}, {82, 14, AK12}, {108, 2, PKP},
		{107, 20, AK12}, {120, -5, AK12}, {126, 14, SVD}};
	return s;
}
inline std::vector<Spawn> CounterattackWave(int wave)
{
	std::vector<Spawn> s = {{174, 12, AK12}, {174, 4, AK12}, {174, -6, wave == 0 ? AK12 : PKP}, {172, 28, AK12}};
	if (wave == 2) s.push_back({174, 20, SVD});
	return s;
}

// True if the straight line a-b passes through the box.
inline bool SegmentHitsBox(const Vec3& a, const Vec3& b, const Box& box)
{
	const double lo[3] = {box.x - box.sx / 2, box.y - box.sy / 2, box.z};
	const double hi[3] = {box.x + box.sx / 2, box.y + box.sy / 2, box.z + box.sz};
	const double from[3] = {a.x, a.y, a.z}, dir[3] = {b.x - a.x, b.y - a.y, b.z - a.z};
	double t0 = 0, t1 = 1;
	for (int i = 0; i < 3; ++i)
	{
		if (std::abs(dir[i]) < 1e-9)
		{
			if (from[i] < lo[i] || from[i] > hi[i]) return false;
			continue;
		}
		double n = (lo[i] - from[i]) / dir[i], f = (hi[i] - from[i]) / dir[i];
		if (n > f) std::swap(n, f);
		t0 = std::max(t0, n);
		t1 = std::min(t1, f);
		if (t0 > t1) return false;
	}
	return true;
}

inline bool LineBlocked(const std::vector<Box>& boxes, const Vec3& a, const Vec3& b)
{
	for (const Box& box : boxes) if (SegmentHitsBox(a, b, box)) return true;
	return false;
}

// One-metre walkability grid with A* and cover search.
class NavGrid
{
public:
	static constexpr int Cols = static_cast<int>(kMapLength);
	static constexpr int Rows = static_cast<int>(kMapHalfWidth * 2);

	explicit NavGrid(const std::vector<Box>& inBoxes) : boxes(inBoxes), blocked(Cols * Rows, false)
	{
		const double r = 0.45;
		for (const Box& b : boxes)
		{
			if (b.z + b.sz < 0.3 || b.z > 1.8) continue;
			for (int i = 0; i < Cols * Rows; ++i)
			{
				const Vec3 c = Center(i);
				if (std::abs(c.x - b.x) < b.sx / 2 + r && std::abs(c.y - b.y) < b.sy / 2 + r) blocked[i] = true;
			}
		}
	}

	static Vec3 Center(int i) { return {i % Cols + 0.5, i / Cols + 0.5 - kMapHalfWidth, 0}; }
	static int CellAt(double x, double y)
	{
		const int c = std::clamp(static_cast<int>(std::floor(x)), 0, Cols - 1);
		const int r = std::clamp(static_cast<int>(std::floor(y + kMapHalfWidth)), 0, Rows - 1);
		return r * Cols + c;
	}
	bool IsBlocked(int i) const { return blocked[i]; }

	int NearestOpen(double x, double y) const
	{
		const int start = CellAt(x, y);
		if (!blocked[start]) return start;
		int best = -1;
		double bestDist = 1e9;
		for (int i = 0; i < Cols * Rows; ++i)
		{
			const Vec3 c = Center(i);
			const double d = std::hypot(c.x - x, c.y - y);
			if (!blocked[i] && d < bestDist) { best = i; bestDist = d; }
		}
		return best;
	}

	// Waypoints from start to goal, empty if unreachable.
	std::vector<Vec3> FindPath(double x0, double y0, double x1, double y1) const
	{
		const int from = NearestOpen(x0, y0), to = NearestOpen(x1, y1);
		std::vector<double> cost(Cols * Rows, 1e9);
		std::vector<int> prev(Cols * Rows, -1);
		using Node = std::pair<double, int>;
		std::priority_queue<Node, std::vector<Node>, std::greater<Node>> open;
		const Vec3 goal = Center(to);
		const auto guess = [&goal](int i) { const Vec3 c = Center(i); return std::hypot(c.x - goal.x, c.y - goal.y); };
		cost[from] = 0;
		open.push({guess(from), from});
		while (!open.empty())
		{
			const Node top = open.top();
			const int cur = top.second;
			open.pop();
			if (cur == to) break;
			if (top.first > cost[cur] + guess(cur) + 1e-6) continue;
			const int cx = cur % Cols, cy = cur / Cols;
			for (int dy = -1; dy <= 1; ++dy) for (int dx = -1; dx <= 1; ++dx)
			{
				const int nx = cx + dx, ny = cy + dy;
				if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= Cols || ny >= Rows) continue;
				const int next = ny * Cols + nx;
				// No cutting corners.
				if (blocked[next] || blocked[cy * Cols + nx] || blocked[ny * Cols + cx]) continue;
				const double c = cost[cur] + (dx && dy ? 1.41421356 : 1.0);
				if (c < cost[next]) { cost[next] = c; prev[next] = cur; open.push({c + guess(next), next}); }
			}
		}
		std::vector<Vec3> path;
		if (cost[to] >= 1e9) return path;
		for (int i = to; i != -1; i = prev[i]) path.push_back(Center(i));
		std::reverse(path.begin(), path.end());
		return path;
	}

	// Nearest spot that hides a crouching soldier from the threat but lets them stand and shoot.
	bool FindCover(double x, double y, const Vec3& threatEye, double radius, Vec3& out) const
	{
		double best = 1e9;
		for (int i = 0; i < Cols * Rows; ++i)
		{
			if (blocked[i]) continue;
			const Vec3 c = Center(i);
			const double d = std::hypot(c.x - x, c.y - y);
			if (d > radius || d >= best || std::hypot(c.x - threatEye.x, c.y - threatEye.y) < 10) continue;
			if (LineBlocked(boxes, {c.x, c.y, 1.55}, threatEye)) continue;
			if (!LineBlocked(boxes, {c.x, c.y, 0.95}, threatEye)) continue;
			best = d;
			out = c;
		}
		return best < 1e9;
	}

private:
	std::vector<Box> boxes;
	std::vector<bool> blocked;
};
}
