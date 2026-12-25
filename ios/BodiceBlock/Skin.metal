// Skin (story 9.9): RealityKit's lit surface with the skin's colour, a soft sheen, and a little warm light coming back
// out of the skin, most where it turns from the camera (an approximation of light scattered under the skin).
#include <metal_stdlib>
#include <RealityKit/RealityKit.h>
using namespace metal;

[[visible]]
void skinSurface(realitykit::surface_parameters params)
{
    float2 uv = params.geometry().uv0();
    uv.y = 1.0 - uv.y;
    constexpr sampler s(address::repeat, filter::linear, mip_filter::linear);
    half4 colour = params.textures().base_color().sample(s, uv);
    half3 albedo = colour.rgb * half3(params.material_constants().base_color_tint());
    params.surface().set_base_color(albedo);
    params.surface().set_roughness(0.5h);
    params.surface().set_metallic(0.0h);
    params.surface().set_specular(0.35h);
    float3 n = normalize(params.geometry().normal());
    float3 v = normalize(params.geometry().view_direction());
    half edge = half(pow(1.0 - saturate(abs(dot(n, v))), 2.0));
    params.surface().set_emissive_color(albedo * albedo * half3(0.16h, 0.06h, 0.04h) * (0.25h + edge) // kept small: it shows in shadow too);
}
