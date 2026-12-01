/**
 * MAKE HER REAL — her figure goes through the user's own graph as img2img, so she stands the way
 * she's drawn.
 */
import { check } from "./harness.ts";
import { poseWorkflow, ZIMAGE_WORKFLOW } from "../src/lib/diffusion.ts";

const USER = `{"1":{"class_type":"CheckpointLoaderSimple","inputs":{"ckpt_name":"ZImage\\\\SwarmUI_Z-Image-Turbo-FP8Mix.safetensors"}},"2":{"class_type":"CLIPLoader","inputs":{"clip_name":"qwen_3_4b.safetensors","type":"lumina2"}},"3":{"class_type":"VAELoader","inputs":{"vae_name":"Flux\\\\ae.safetensors"}},"4":{"class_type":"CLIPTextEncode","inputs":{"text":"%prompt%","clip":["2",0]}},"5":{"class_type":"CLIPTextEncode","inputs":{"text":"%negative%","clip":["2",0]}},"6":{"class_type":"EmptySD3LatentImage","inputs":{"width":"%width%","height":"%height%","batch_size":1}},"7":{"class_type":"KSampler","inputs":{"seed":"%seed%","steps":8,"cfg":1,"sampler_name":"euler","scheduler":"simple","denoise":1,"model":["1",0],"positive":["4",0],"negative":["5",0],"latent_image":["6",0]}},"8":{"class_type":"VAEDecode","inputs":{"samples":["7",0],"vae":["3",0]}},"9":{"class_type":"SaveImage","inputs":{"filename_prefix":"warp","images":["8",0]}}}`;

for (const [name, wf] of [["the user's Z-Image graph", USER], ["the built-in Z-Image preset", ZIMAGE_WORKFLOW]] as const) {
  const out = poseWorkflow(wf);
  const g = out ? JSON.parse(out) : {};
  const ks = Object.values(g).find((n: any) => n.class_type === "KSampler") as any;
  const enc = ks && g[ks.inputs.latent_image[0]];
  const scale = enc && g[enc.inputs.pixels[0]];
  const load = scale && g[scale.inputs.image[0]];
  check(`${name}: her figure feeds the sampler`, enc?.class_type === "VAEEncode" && scale?.class_type === "ImageScale" && load?.inputs.image === "%pose%", out?.slice(0, 200));
  check(`${name}: encoded with the graph's own VAE`, JSON.stringify(enc?.inputs.vae) === '["3",0]', enc?.inputs.vae);
  check(`${name}: denoise is the setting's`, ks?.inputs.denoise === "%denoise%");
  check(`${name}: the empty latent is gone`, !Object.values(g).some((n: any) => /^Empty/.test(n.class_type)));
  check(`${name}: everything else is untouched`, ks?.inputs.steps === 8 && ks?.inputs.cfg === 1 && g["2"].inputs.type === "lumina2" && g["1"].inputs.ckpt_name === "ZImage\\SwarmUI_Z-Image-Turbo-FP8Mix.safetensors");
}
check("a graph with nothing to replace says so", poseWorkflow(`{"1":{"class_type":"SaveImage","inputs":{}}}`) === null);

{
  // A diffusion-only model loads through UNETLoader; the pose branch still finds the VAE it decodes with.
  const unet = `{"1":{"class_type":"UNETLoader","inputs":{"unet_name":"PerfecZion_4.0_FP8.safetensors","weight_dtype":"default"}},"2":{"class_type":"CLIPLoader","inputs":{"clip_name":"qwen_3_4b.safetensors","type":"lumina2"}},"3":{"class_type":"VAELoader","inputs":{"vae_name":"Flux\\\\ae.safetensors"}},"4":{"class_type":"CLIPTextEncode","inputs":{"text":"%prompt%","clip":["2",0]}},"5":{"class_type":"CLIPTextEncode","inputs":{"text":"%negative%","clip":["2",0]}},"6":{"class_type":"EmptySD3LatentImage","inputs":{"width":"%width%","height":"%height%","batch_size":1}},"7":{"class_type":"KSampler","inputs":{"seed":"%seed%","steps":12,"cfg":1,"sampler_name":"dpmpp_3m_sde","scheduler":"simple","denoise":1,"model":["1",0],"positive":["4",0],"negative":["5",0],"latent_image":["6",0]}},"8":{"class_type":"VAEDecode","inputs":{"samples":["7",0],"vae":["3",0]}},"9":{"class_type":"SaveImage","inputs":{"filename_prefix":"warp","images":["8",0]}}}`;
  const g = JSON.parse(poseWorkflow(unet) ?? "{}");
  const enc = g[g["7"]?.inputs.latent_image[0]];
  check("a UNETLoader graph gets the pose branch too, encoded with its VAE", enc?.class_type === "VAEEncode" && JSON.stringify(enc.inputs.vae) === '["3",0]');
  const { withPrefix } = await import("../src/lib/diffusion.ts");
  check("the prefix goes in front once", withPrefix({ url: "", backend: "comfy", prompt_prefix: "score_9, score_8_up," }, "1girl") === "score_9, score_8_up, 1girl" && withPrefix({ url: "", backend: "comfy" }, "1girl") === "1girl");
}
