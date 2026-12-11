// generate-skill.js
const fs = require('fs');
const path = require('path');

// 当前目录
const dir = __dirname;

// 匹配所有 skills*.js 文件
const files = fs.readdirSync(dir).filter(f => /^skills.*\.js$/.test(f) && f !== 'skill.js');

const imports = [];
const spreadOps = [];

files.forEach(file => {
    const varName = file.replace(/\.js$/, '');
    imports.push(`import ${varName} from './${file}';`);
    spreadOps.push(`...${varName},`);
});

const output = `${imports.join('\n')}\n\nexport const skill = {\n    ${spreadOps.join('\n    ')}\n};\n`;

fs.writeFileSync(path.join(dir, 'skill.js'), output, 'utf-8');
console.log(`已生成 skill.js，共合并 ${files.length} 个技能文件。`);