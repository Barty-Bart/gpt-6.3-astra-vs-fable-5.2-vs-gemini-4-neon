import bpy
s=bpy.context.scene; r=s.render
bad=[]
for c,n in ((bpy.data.images,'image'),(bpy.data.libraries,'library')):
    for i in c:
        import os
        p=bpy.path.abspath(i.filepath) if i.filepath else ''
        if p and not getattr(i,'packed_file',None) and not os.path.exists(p): bad.append((n,i.name,p))
print('INFO',dict(scenes=[x.name for x in bpy.data.scenes],engine=r.engine,res=(r.resolution_x,r.resolution_y,r.resolution_percentage),fps=r.fps/r.fps_base,frames=(s.frame_start,s.frame_end,s.frame_step),cam=s.camera and s.camera.name,cams=[o.name for o in bpy.data.objects if o.type=='CAMERA'],markers=[(m.frame,m.camera and m.camera.name) for m in s.timeline_markers],samples=s.eevee.taa_render_samples,raytracing=getattr(s.eevee,'use_raytracing',None),mblur=r.use_motion_blur,compositor=r.use_compositing,seq=r.use_sequencer,objs=len(s.objects),tris=sum(len(o.data.polygons) for o in s.objects if o.type=='MESH'),view=(s.view_settings.view_transform,s.view_settings.look,s.view_settings.exposure),collections=[c.name for c in bpy.data.collections][:30],missing=bad,texts=[(t.name,t.use_module) for t in bpy.data.texts],out=r.filepath,fmt=r.image_settings.file_format))
