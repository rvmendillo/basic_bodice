# fitting-3d

## ADDED Requirements

### Requirement: Nobody is shown without a base garment
The 3D view SHALL show every person in a plain base garment under what is draped, and SHALL draw no skin under it. A child's SHALL cover the trunk from the neck to the middle of the thigh. An adult's SHALL cover at least the chest of a woman and everyone's hips. Whoever is not known SHALL wear the child's.

#### Scenario: A children's skirt
- **WHEN** a Kids style is shown in 3D, on a girl or a boy of any size
- **THEN** the child wears a closed top and shorts under it, and no skin is drawn there

#### Scenario: Only a skirt or only a bodice
- **WHEN** an adult wears only a skirt, or only a bodice
- **THEN** the rest of the trunk is covered by the base garment, whatever the measurements and the face

#### Scenario: A low neckline
- **WHEN** a woman wears a bodice with a low neckline or a bustier
- **THEN** the base garment ends above the bust, without straps
