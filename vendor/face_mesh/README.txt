MediaPipe Face Mesh (legacy solution), npm package @mediapipe/face_mesh 0.4.1633559619.
License: Apache-2.0. Source: https://github.com/google-ai-edge/mediapipe
Modification: the dynamic code generation (new Function) in createNamedFunction, craftInvokerFunction and __emval_get_method_caller of the two *_wasm_bin.js files is replaced by equivalent closures, so the files run under the extension content security policy without unsafe-eval.
