// 그릇 수도회의 표식: 손잡이가 뿔처럼 굽은 작은 항아리. q: 매단 곳에서 아래로 +y, 높이 5cm×k
#pragma once
static float vesselR(float y) { return .0075f + .0098f * expf(-powf((y - .026f) / .0130f, 2)) + .0040f * expf(-powf(y / .0045f, 2)); }
static float vessel(V3 q, float k) { q = q / k; float y = q.y, r = hyp(q.x, q.z); float d = smax(std::max(r - vesselR(y), y - .049f), -.002f - y, .003f) * .72f; d = std::min(d, hyp(hyp(std::fabs(q.x) - .0125f, y - .012f) - .0088f, q.z) - .0024f); d = std::min(d, hyp(hyp(q.x, y + .0065f) - .0056f, q.z) - .0020f); return d * k; }
