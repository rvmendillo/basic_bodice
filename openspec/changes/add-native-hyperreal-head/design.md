## Decisions
- **Denser head:** midpoint subdivision of the head's render triangles; new vertices follow in edge order, so the same triangles give the same mesh. No smoothing, so without a scan nothing changes and the head isn't refined.
- **Scan detail:** a height field seen from the front (avatar −Y). Front-facing vertices over the scan take its depth within 4 mm. A 4-ring blur of the hit weights fades the move at the scan's edge. The surface is stored with the matched body's 468 face points, and lined up on today's by `similarity3`.
- **Skin:** RealityKit `CustomMaterial` with a surface shader. The scattering is an emissive term: albedo² × (0.30, 0.12, 0.08) × (0.35 + edge²). It is not a true subsurface pass, which RealityKit doesn't offer. If the shader cannot load, the normal PBR material is used.
- **Hair and eyes:** the face's `bake`, run on the part's own mesh with the hair mask or the iris circles as alpha, then `photoPart` keeps the texture's own brightness pattern and cut-out.
- **Storage:** a third sealed file, versioned "BBX1" sections. Unknown sections are skipped; unreadable extras are dropped and the face is kept.
