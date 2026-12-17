/**
 * Lightweight Adobe CSInterface wrapper for CEP 11/12.
 * Provides evalScript, extension path resolution, and CEP event helpers.
 */
(function (global) {
  "use strict";

  var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
  };

  function CSInterface() {
    this.hostEnvironment = window.__adobe_cep__
      ? JSON.parse(window.__adobe_cep__.getHostEnvironment())
      : null;
  }

  CSInterface.prototype.evalScript = function (script, callback) {
    if (!window.__adobe_cep__) {
      if (callback) {
        callback("EvalScript error: __adobe_cep__ is not available.");
      }
      return;
    }
    if (callback === null || callback === undefined) {
      callback = function () {};
    }
    window.__adobe_cep__.evalScript(script, callback);
  };

  CSInterface.prototype.getSystemPath = function (pathType) {
    if (!window.__adobe_cep__) {
      return "";
    }
    var path = decodeURI(window.__adobe_cep__.getSystemPath(pathType));
    if (navigator.platform.indexOf("Win") > -1 && path.indexOf("file:///") === 0) {
      path = path.slice(8);
    } else if (path.indexOf("file://") === 0) {
      path = path.slice(7);
    }
    return path;
  };

  CSInterface.prototype.addEventListener = function (type, listener, obj) {
    if (window.__adobe_cep__) {
      window.__adobe_cep__.addEventListener(type, listener, obj);
    }
  };

  CSInterface.prototype.removeEventListener = function (type, listener, obj) {
    if (window.__adobe_cep__) {
      window.__adobe_cep__.removeEventListener(type, listener, obj);
    }
  };

  CSInterface.prototype.getHostEnvironment = function () {
    return this.hostEnvironment;
  };

  CSInterface.prototype.closeExtension = function () {
    if (window.__adobe_cep__) {
      window.__adobe_cep__.closeExtension();
    }
  };

  global.SystemPath = SystemPath;
  global.CSInterface = CSInterface;
})(window);
