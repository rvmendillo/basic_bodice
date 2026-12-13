# Story 4.3: Cutting layout — seam allowance, grainlines, cut counts

Status: done

Sources: standard commercial practice (5/8" seam allowance, grain parallel to CB/CF, front cut on fold at CF);
public-domain drafting texts checked: Hecklinger, "The Keystone" Jacket and Dress Cutter (Gutenberg 78496),
Handbook on Dress and Cloak Cutting (Gutenberg 74716), Myers, Home Dressmaking (archive.org). They give no fixed figures.

## Acceptance Criteria
1. Seam allowance choice None / 3/8 / 1/2 / 5/8, saved as a preference; cutting line drawn outside each finished piece, mitred corners (limit 3x).
2. Front: no allowance on the CF fold. Back: allowance all round (CB is a seam).
3. Grainline arrows on both pieces, parallel to CB/CF. Labels "Cut 2" (back) and "Cut 1 on fold" (front).
4. New step C "Cutting Layout" in steps, pattern view and exports.

## Review (code-review low)
- Fixed: joint allowance taken from the edge that starts there (front neck had none).
