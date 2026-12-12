export async function createIllus(ctx, whale) { return { render(ctx, t, rt) { ctx.renderer.setRenderTarget(rt); ctx.renderer.setClearColor(0x0a2050, 1); ctx.renderer.clear(); } }; }
