# same for every model: Eevee, 1920x1080, 24 fps, frames 1-336, 64 samples, PNG. Light, colour and camera stay the model's own.
import bpy,sys
out=sys.argv[sys.argv.index('--')+1]; s=bpy.context.scene; r=s.render
r.engine='BLENDER_EEVEE'; r.resolution_x,r.resolution_y,r.resolution_percentage=1920,1080,100; r.fps,r.fps_base=24,1
s.frame_start,s.frame_end,s.frame_step=1,336,1; s.eevee.taa_render_samples=64
if 'MAIN_CAMERA' in s.objects: s.camera=s.objects['MAIN_CAMERA']
r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGB'; r.use_border=False; r.use_stamp=False; r.use_overwrite=True
r.filepath=out+'/f_####'; bpy.ops.render.render(animation=True)
