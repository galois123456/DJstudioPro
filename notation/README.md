# 악보 모듈에 포함된 외부 자료

- **PDF.js 5.4.624**는 pdfjs-dist의 legacy/build/pdf.min.mjs와 legacy/build/pdf.worker.min.mjs를 원문 그대로 문자열로 묶었습니다. PDF를 선택할 때만 pdf-local.js를 읽어 기기에서 문서를 렌더링합니다. Apache License 2.0 전문은 PDFJS-LICENSE.txt에 있습니다.
- **Bravura** 기호는 @vexflow-fonts/bravura 1.0.2의 bravura.otf에서 필요한 33개 윤곽선을 골라 SVG 경로로 변환했습니다. engravings.js에서 사용합니다. 원본 저작권자는 Steinberg Media Technologies GmbH입니다. SIL Open Font License 1.1 전문과 고지문은 Steinberg-OFL.txt에 있습니다.
- 음표 검출, 악보 배치, 편집 및 파일 출력은 앱 내부에서 처리합니다. 위 모듈을 불러오기 위해 외부 CDN이나 변환 서비스를 사용하지 않습니다.

배포할 때 이 폴더를 유지해 주세요. 개발자가 자료를 다시 구성할 때만 dev/build_score_assets.py를 사용합니다.
