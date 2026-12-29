// Replacement for the maintainer's private `jni_cache` module.
// Caches JNI global references established during app setup (see lib.rs setup
// hook): the app ClassLoader and the MainActivity class, so later commands can
// call static helper methods on MainActivity from any thread.

use jni::objects::{GlobalRef, JClass, JObject};
use std::sync::OnceLock;

static CLASS_LOADER: OnceLock<GlobalRef> = OnceLock::new();
static MAIN_ACTIVITY_CLASS: OnceLock<GlobalRef> = OnceLock::new();

pub fn set_class_loader(loader: GlobalRef) -> Result<(), &'static str> {
    CLASS_LOADER
        .set(loader)
        .map_err(|_| "class loader already cached")
}

pub fn set_main_activity_class(class_ref: GlobalRef) -> Result<(), &'static str> {
    MAIN_ACTIVITY_CLASS
        .set(class_ref)
        .map_err(|_| "main activity class already cached")
}

pub fn get_main_activity_jclass() -> Option<JClass<'static>> {
    MAIN_ACTIVITY_CLASS.get().map(|global| {
        // The GlobalRef lives in the static above, so extending the raw
        // pointer's lifetime to 'static is sound. JObject drop is a no-op
        // (global refs are only released by GlobalRef::drop).
        let raw = global.as_obj().as_raw();
        let obj = unsafe { JObject::from_raw(raw) };
        JClass::from(obj)
    })
}

#[allow(dead_code)]
pub fn get_class_loader() -> Option<GlobalRef> {
    CLASS_LOADER.get().cloned()
}
