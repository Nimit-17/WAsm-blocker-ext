(function installBlobDataGuard() {
  const blockedSchemes = /^(blob|data):/i;

  function block(reason) {
    throw new DOMException(reason, "SecurityError");
  }

  function isBlockedUrl(value) {
    return typeof value === "string" && blockedSchemes.test(value.trim());
  }

  function report(reason, value) {
    console.warn("[Blob/Data Download Blocker]", reason, value || "");
  }

  function install(name, fn) {
    try {
      fn();
    } catch (err) {
      console.warn("[Blob/Data Download Blocker] Could not install guard:", name, err);
    }
  }

  const NativeBlob = window.Blob;
  const NativeFile = window.File;

  install("Blob constructor", () => {
    Object.defineProperty(window, "Blob", {
      configurable: false,
      enumerable: false,
      writable: false,
      value: function BlockedBlob() {
        report("Blocked Blob construction");
        block("Blob construction is blocked by extension policy.");
      }
    });

    Object.setPrototypeOf(window.Blob, NativeBlob);
    window.Blob.prototype = NativeBlob.prototype;
  });

  install("File constructor", () => {
    if (!NativeFile) {
      return;
    }

    Object.defineProperty(window, "File", {
      configurable: false,
      enumerable: false,
      writable: false,
      value: function BlockedFile() {
        report("Blocked File construction");
        block("File construction is blocked by extension policy.");
      }
    });

    Object.setPrototypeOf(window.File, NativeFile);
    window.File.prototype = NativeFile.prototype;
  });

  install("URL.createObjectURL", () => {
    Object.defineProperty(URL, "createObjectURL", {
      configurable: false,
      enumerable: false,
      writable: false,
      value: function blockedCreateObjectURL() {
        report("Blocked object URL creation");
        block("blob: URL creation is blocked by extension policy.");
      }
    });
  });

  install("Response.blob", () => {
    Response.prototype.blob = function blockedResponseBlob() {
      report("Blocked Response.blob()");
      block("Response.blob() is blocked by extension policy.");
    };
  });

  install("HTMLCanvasElement.toBlob", () => {
    HTMLCanvasElement.prototype.toBlob = function blockedCanvasToBlob() {
      report("Blocked canvas.toBlob()");
      block("canvas.toBlob() is blocked by extension policy.");
    };
  });

  install("anchor href setter", () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, "href");
    Object.defineProperty(HTMLAnchorElement.prototype, "href", {
      configurable: true,
      enumerable: descriptor ? descriptor.enumerable : true,
      get() {
        return descriptor && descriptor.get
          ? descriptor.get.call(this)
          : this.getAttribute("href") || "";
      },
      set(value) {
        if (isBlockedUrl(value)) {
          report("Blocked anchor href assignment", value);
          block("blob:/data: anchor URLs are blocked by extension policy.");
        }

        if (descriptor && descriptor.set) {
          descriptor.set.call(this, value);
        } else {
          this.setAttribute("href", value);
        }
      }
    });
  });

  install("setAttribute", () => {
    const nativeSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function guardedSetAttribute(name, value) {
      if (
        this instanceof HTMLAnchorElement &&
        String(name).toLowerCase() === "href" &&
        isBlockedUrl(String(value))
      ) {
        report("Blocked anchor href attribute", value);
        block("blob:/data: anchor URLs are blocked by extension policy.");
      }

      return nativeSetAttribute.call(this, name, value);
    };
  });

  install("anchor click", () => {
    const nativeAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function guardedAnchorClick() {
      const href = this.href || this.getAttribute("href") || "";
      if (isBlockedUrl(href)) {
        report("Blocked anchor click download/navigation", href);
        block("blob:/data: anchor clicks are blocked by extension policy.");
      }

      return nativeAnchorClick.call(this);
    };
  });

  install("window.open", () => {
    const nativeOpen = window.open;
    window.open = function guardedOpen(url, target, features) {
      if (isBlockedUrl(url)) {
        report("Blocked window.open", url);
        block("blob:/data: window.open is blocked by extension policy.");
      }

      return nativeOpen.call(window, url, target, features);
    };
  });

  install("location methods", () => {
    const nativeAssign = Location.prototype.assign;
    const nativeReplace = Location.prototype.replace;

    Location.prototype.assign = function guardedAssign(url) {
      if (isBlockedUrl(url)) {
        report("Blocked location.assign", url);
        block("blob:/data: navigation is blocked by extension policy.");
      }

      return nativeAssign.call(this, url);
    };

    Location.prototype.replace = function guardedReplace(url) {
      if (isBlockedUrl(url)) {
        report("Blocked location.replace", url);
        block("blob:/data: navigation is blocked by extension policy.");
      }

      return nativeReplace.call(this, url);
    };
  });

  install("WebAssembly execution", () => {
    if (typeof WebAssembly === "undefined") {
      return;
    }

    // Every WASM execution path is covered:
    //   - instantiate / instantiateStreaming  -> compile + run
    //   - compile / compileStreaming           -> compile to a Module
    //   - validate                             -> bytecode probe
    //   - new Module(...) / new Instance(...)  -> compile / run
    // Note: instantiate/compile/validate normally return a Promise; we throw
    // synchronously at the call site to match the rest of this guard, which is
    // a stricter block (the exception fires before any bytecode is touched)
    // rather than a rejected promise the page could swallow.

    function blockedWasmFn(name) {
      return function blockedWasmApi() {
        report("Blocked WebAssembly." + name + "()");
        block("WebAssembly." + name + "() is blocked by extension policy.");
      };
    }

    const methods = [
      "instantiate",
      "instantiateStreaming",
      "compile",
      "compileStreaming",
      "validate"
    ];

    for (const name of methods) {
      if (typeof WebAssembly[name] === "function") {
        Object.defineProperty(WebAssembly, name, {
          configurable: false,
          enumerable: false,
          writable: false,
          value: blockedWasmFn(name)
        });
      }
    }

    const constructors = ["Module", "Instance", "CompileError", "LinkError"];
    for (const name of constructors) {
      if (typeof WebAssembly[name] !== "function") {
        continue;
      }
      if (name === "CompileError" || name === "LinkError") {
        continue; // error types are harmless; kept in the list for clarity
      }

      const Native = WebAssembly[name];
      const Blocked = function BlockedWasmConstructor() {
        report("Blocked WebAssembly." + name + " construction");
        block("WebAssembly." + name + " is blocked by extension policy.");
      };
      Object.setPrototypeOf(Blocked, Native);
      Blocked.prototype = Native.prototype;

      Object.defineProperty(WebAssembly, name, {
        configurable: false,
        enumerable: false,
        writable: false,
        value: Blocked
      });
    }
  });
})();
