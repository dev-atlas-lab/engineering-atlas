# Kubernetes Icon Assets — Attribution and License Notices

## Source & Pinned Revision

- **Upstream Repository:** `kubernetes/community` (`https://github.com/kubernetes/community/tree/a620d469b204a55912856084eae1f92a299b4852/icons`)
- **Pinned Commit SHA:** `a620d469b204a55912856084eae1f92a299b4852` (2026-11-18)
- **Audit Record:** [docs/architecture/provider-icon-source-audit.md](../../../../../docs/architecture/provider-icon-source-audit.md)
- **Machine-Readable Inventory:** [MANIFEST.json](./MANIFEST.json)

## License Notice

Per `kubernetes/community/icons/README.md` at commit `a620d469b204a55912856084eae1f92a299b4852`:

> The Kubernetes Icons Set is licensed under a choice of either Apache-2.0 or CC-BY-4.0 (Creative Commons Attribution 4.0 International). The Kubernetes logo is a registered trademark of The Linux Foundation, and use of it as a trademark is subject to The Linux Foundation's Trademark Usage Guidelines at https://www.linuxfoundation.org/trademark-usage/.

Engineering Atlas redistributes these curated, unmodified SVG files under the **Apache License, Version 2.0** (`https://github.com/kubernetes/community/blob/a620d469b204a55912856084eae1f92a299b4852/LICENSE`).

## Trademark Notice & Usage Constraints

- **Kubernetes®** is a registered trademark of **The Linux Foundation**.
- Use of Kubernetes marks is governed by [The Linux Foundation Trademark Usage Guidelines](https://www.linuxfoundation.org/legal/trademark-usage).
- Engineering Atlas is an independent educational platform and is not affiliated with, sponsored by, or endorsed by CNCF or The Linux Foundation.
- All 13 SVG files in this directory are copied **verbatim and unmodified** from upstream (no color edits, redrawing, cropping, SVGO transforms, or proportion changes). SHA-256 checksums in `MANIFEST.json` enforce byte-for-byte integrity in automated tests.

## Curated Pilot Inventory (13 Unlabeled SVG Assets)

| Canonical Asset ID | Local File | Upstream Path (`a620d469b204a55912856084eae1f92a299b4852`) |
|---|---|---|
| `kubernetes:pod` | `pod.svg` | `icons/svg/resources/unlabeled/pod.svg` |
| `kubernetes:deployment` | `deploy.svg` | `icons/svg/resources/unlabeled/deploy.svg` |
| `kubernetes:statefulset` | `sts.svg` | `icons/svg/resources/unlabeled/sts.svg` |
| `kubernetes:daemonset` | `ds.svg` | `icons/svg/resources/unlabeled/ds.svg` |
| `kubernetes:service` | `svc.svg` | `icons/svg/resources/unlabeled/svc.svg` |
| `kubernetes:ingress` | `ing.svg` | `icons/svg/resources/unlabeled/ing.svg` |
| `kubernetes:configmap` | `cm.svg` | `icons/svg/resources/unlabeled/cm.svg` |
| `kubernetes:secret` | `secret.svg` | `icons/svg/resources/unlabeled/secret.svg` |
| `kubernetes:persistent-volume` | `pv.svg` | `icons/svg/resources/unlabeled/pv.svg` |
| `kubernetes:persistent-volume-claim` | `pvc.svg` | `icons/svg/resources/unlabeled/pvc.svg` |
| `kubernetes:storage-class` | `sc.svg` | `icons/svg/resources/unlabeled/sc.svg` |
| `kubernetes:node` | `node.svg` | `icons/svg/infrastructure_components/unlabeled/node.svg` |
| `kubernetes:namespace` | `ns.svg` | `icons/svg/resources/unlabeled/ns.svg` |

## Deliberately Excluded Assets (Slice 3)

- **`control_plane_components/` (`api.svg`, `sched.svg`, `c-m.svg`, `c-c-m.svg`, `kubelet.svg`, `k-proxy.svg`):** Upstream currently provides `labeled/` SVGs only (no `unlabeled/` variant). Excluded from Slice 3 pending visual legibility evaluation of miniature embedded text at `20×20` px.
- **Remaining Kubernetes resource/infrastructure icons (`rs`, `job`, `cronjob`, `hpa`, `vpa`, `netpol`, `role`, `c-role`, `rb`, `crb`, `sa`, `etcd`, `control-plane`, `ca`, `psp`, etc.):** Kept out of the initial curated pilot to avoid speculative unused assets; `psp` is also a removed Kubernetes API. Additional verified `unlabeled/` icons can be added in follow-up slices when a specific scene needs them.
- **Main Kubernetes wheel logo (`kubernetes/kubernetes/logo`):** Not part of `kubernetes/community/icons` and not included here.
- **AWS, Microsoft Azure, and Microsoft Entra icons:** Deferred (`NEEDS_LEGAL_REVIEW` per Slice 0 audit); zero AWS or Azure assets are included.
