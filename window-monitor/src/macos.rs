use block2::RcBlock;
use objc2::rc::autoreleasepool;
use objc2_app_kit::{
    NSWorkspace, NSWorkspaceDidActivateApplicationNotification, NSWorkspaceDidWakeNotification,
    NSWorkspaceSessionDidBecomeActiveNotification,
};
use objc2_foundation::{NSNotification, NSOperationQueue, NSRunLoop};
use std::ptr::NonNull;
use std::rc::Rc;

fn foreground(workspace: &NSWorkspace) -> Option<String> {
    autoreleasepool(|_| {
        workspace
            .frontmostApplication()
            .and_then(|app| app.localizedName())
            .map(|name| name.to_string())
    })
}

pub fn listen(publish: impl Fn(Option<String>) + 'static) {
    let workspace = NSWorkspace::sharedWorkspace();
    let center = workspace.notificationCenter();
    let queue = NSOperationQueue::mainQueue();
    let publish = Rc::new(publish);
    let handler = Rc::clone(&publish);
    let observed_workspace = workspace.clone();
    let callback = RcBlock::new(move |_: NonNull<NSNotification>| {
        handler(foreground(&observed_workspace));
    });

    // Deliver on the main queue so AppKit and the retained callback stay on the listener thread.
    let _observers = unsafe {
        [
            NSWorkspaceDidActivateApplicationNotification,
            NSWorkspaceDidWakeNotification,
            NSWorkspaceSessionDidBecomeActiveNotification,
        ]
        .map(|notification| {
            center.addObserverForName_object_queue_usingBlock(
                Some(notification),
                None,
                Some(&queue),
                &callback,
            )
        })
    };
    publish(foreground(&workspace));
    NSRunLoop::currentRunLoop().run();
}
