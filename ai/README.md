# AI 음원 분리 구성 요소

이 폴더에는 추론 모델, ONNX Runtime Web, 관련 고지가 함께 들어 있습니다. 앱은 사용자가 분석을 시작할 때 같은 폴더에서 필요한 파일을 읽습니다. 음원과 분석 결과를 서버에 올리는 코드는 없습니다. 아래 링크는 출처 확인과 개발용 재현 자료입니다.

## SCNet

- [SCNet](https://github.com/starrytong/SCNet) · Copyright (c) 2024 starrytong · MIT. 저작권 및 허가 전문은 SCNet-LICENSE.txt에 있습니다.
- Tong et al.의 논문 *SCNet: Sparse Compression Network for Music Source Separation*을 참조하세요.
- [audiojs/scnet 변환 모델](https://huggingface.co/audiojs/scnet/tree/e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46)의 scnet.int8.onnx를 사용했습니다. [고정 버전 원본](https://huggingface.co/audiojs/scnet/resolve/e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46/scnet.int8.onnx)과 [모델 설명](https://huggingface.co/audiojs/scnet)을 참고하세요.
- 원본 SHA-256은 `98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845`입니다.
- v1.11은 메모리 사용량을 줄이기 위해 고정 시간축을 476프레임에서 174프레임으로 바꾸고 이에 의존하는 그래프 차원과 직교 정규 DFT 표를 다시 계산했습니다. 학습 가중치는 유지했습니다. 이 모델은 model.js에 Base64로 포함됩니다. 디코딩한 ONNX의 SHA-256은 `7cf423a25badde8bcc46dd50ca618d256077ff00f44a0fba18632bd09d28a49b`입니다.
- [@audio/neural-separate 0.7.1](https://www.npmjs.com/package/@audio/neural-separate/v/0.7.1)에서 변환 모델 사용 규격을 참고했습니다. AudioJS-NOTICE.txt는 해당 프로젝트의 고지 원문입니다. 거기에 언급된 다른 모델은 이 앱에 포함되지 않습니다.

## 추론 런타임

- [ONNX Runtime Web 1.23.2](https://www.npmjs.com/package/onnxruntime-web/v/1.23.2) · Copyright (c) Microsoft Corporation · MIT. ORT-LICENSE.txt와 ThirdPartyNotices.txt를 함께 배포합니다.
- runtime.js는 ort.wasm.min.mjs와 ort-wasm-simd-threaded.mjs를 문자열 형태로 담고 있습니다. wasm.js는 ort-wasm-simd-threaded.wasm을 Base64로 담습니다. 디코딩한 WASM의 SHA-256은 `45eaee27761ad883742a8d4b8fce1538d60ce43b51adf1726fafccc59b8c1a15`입니다.
- Web Worker에서 WASM 스레드 1개로 동작합니다. AI 처리는 별도의 추론용 메모리를 사용합니다. 기기 상태와 브라우저의 지원 범위에 따라 실행이 제한될 수 있습니다.

## 개발용 재생성

앱 실행에는 다음 작업이 필요 없습니다. 재생성하려면 프로젝트 루트에 위 원본을 scnet.int8.onnx로 준비하고 Python 환경에 onnx와 numpy를 설치합니다. ONNX Runtime Web의 동일 버전 패키지를 별도로 풀어 dist 디렉터리 경로를 지정합니다.

```sh
python3 dev/ai/patchmodel.py
python3 dev/build_ai.py --model scnet4s.onnx --ort /path/to/onnxruntime-web/dist
node dev/tests/separate.cjs
```

추론 워커만 수정했다면 인수 없이 `python3 dev/build_ai.py`를 실행합니다. 다른 모델로 교체할 때는 입력과 출력 배치, 변환 규격, 라이선스, 저장 키를 다시 확인하세요.
