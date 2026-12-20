## ADDED Requirements

### Requirement: A realistic, customizable person
The system SHALL show the draped garment on a textured person (skin, eyes, eyebrows, eyelashes, hair), female or male, shaped to the measurements, and SHALL let the user choose the body, the hairstyle and the hair, skin, eye and fabric colours with an sRGB + alpha colour picker, kept per profile.

#### Scenario: Customize
- **WHEN** the user picks a hairstyle and types `#3d5a8080` for the fabric
- **THEN** that hair is shown and the fabric is blue and half transparent, and the same look returns after a reload
