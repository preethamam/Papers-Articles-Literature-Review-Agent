# Gold Related Works — Graph-based synthetic crack generation (Dijkstra path tracing)

> Extracted verbatim from the source PDF as a style/structure exemplar. Do not cite as if it were the user's own paper.

1.1. Related work
Prior research on synthetic crack generation spans three broad
methodological traditions, each developed within distinct disciplinary
contexts. The first originates in computer graphics, where physically
motivated simulations and procedural geometric models have been
developed to render fracture patterns for visualization, animation, and
material modeling. The second comprises classical image-processing
and procedural noise-based approaches developed specifically for civil
infrastructure inspection, prioritizing geometric plausibility over photorealism. The third encompasses recent deep learning-based generative
methods, including GANs, VAEs, and diffusion models, which synthesize photorealistic crack imagery conditioned on annotated training
datasets. The following subsections review representative contributions
across these three traditions, establishing the methodological landscape
against which the proposed framework is positioned.
1.1.1. Computer graphics-based crack pattern generation
Chiba et al. [60] simulated crack patterns by iteratively propagating
cracks under random forces, repulsion, and attraction. Hirota et al. [61]
generated cracks with a spring-network model where spring breakage
from stress forms fracture lines. O’Brien and Hodgins [62] generated cracks by analyzing finite element stress tensors and dynamically
retessellating the mesh. Gobron and Chiba [63] generated cracks by
releasing stress along unstable cells and dynamically adjusting crack
paths. Mould [64] generated fractures using a noise-weighted Voronoi
diagram where edge weights control crack tortuosity. However, the
tortuosity of the fracture is a function of edge weight; larger or smaller
weights produce non-uniform fracture patterns.
Kusuma [65] simulated cracks with a graph model using energy reduction, resistance, and deviation angles for artistic patterns. However,
the crack patterns generated were linear and hardly resembled or had
details similar to the concrete or pavement surfaces. Iben and O’Brien
Automation in Construction 190 (2026) 107122
3

P. Manjunatha et al.
[66] generated cracks by evolving stress fields on triangle meshes and
locally remeshing when stress exceeds toughness. Muguercia et al. [67]
generated fractures using physically-based simulations, geometry-based
procedures, and example-based methods. Zhang et al. [68] generated
cracks with a cracking node method combining stress–energy criteria
and stress relaxation rules.
Chitalu et al. [69] simulated cracks with an extended finite element
method using Rankine criteria and strain energy release. Zhao et al.
[70] generated cracks with a plastic phase-field model coupling fracture
theory and von Mises yield criterion. Mandal et al. [71] simulated
fractures by marking tetrahedral mesh edges exceeding stress thresholds without remeshing. Jung and Redenbach [72] modeled cracks
as minimum-weight surfaces in 3D Voronoi diagrams optimized for
connected crack structures. Huang and Kanai [73] generated fractures using a deep generative model mapping collision impulses to
mesh-preserving fracture patterns.
1.1.2. Classical synthetic crack generation methods for civil infrastructure
Jahanshahi et al. [74] created randomized synthetic cracks by
manually segmenting real crack images in Adobe Photoshop, followed
by random scaling and rotation. This approach still required initial
manual effort. Mukai et al. [75] applied a simulation technique combining a rigid body spring model with Delaunay triangulation to form
cracks. The generated cracks exhibited sharp boundaries and appeared
unrealistic. Lee et al. [76] introduced a crack synthesis method driven
by Brownian motion. Real cracks show high tortuosity, while their
synthetic ones were straighter and less tortuous. Moreover, Brownian
paths produced extreme fluctuations, making parameters hard to tune.
Cropping Brownian strands also yielded unrealistic cracks. Kanaeva
and Ivanova [77] utilized public semantic crack datasets, overlaying
them onto pavement images with scaling, cropping, and rotation. This
method did not fully synthesize new cracks. Gong and Wang [78]
presented a procedural approach to produce pavement crack images
with Perlin noise and basic textures imitating real cracks. The resulting cracks appeared straight and lacked tortuosity. Zhai et al. [79]
investigated synthetic data augmentation for pixel-level fatigue crack
detection in steel using fully convolutional networks. Their method
generated random geometric maps from Simplex noise. Crack and
weld shapes were derived from transforming the noise, requiring an
additional graphics module for textures. Rill-García et al. [80] proposed
Syncrack, an adapted 1D Perlin noise method, to create synthetic pavement and concrete crack images with precise annotations, enhancing
crack detection. However, the generated cracks were repetitive, linear,
and minimally tortuous.
1.1.3. Deep learning-based synthetic crack generation methods for civil
infrastructure
Zhang et al. [81] generated cracks using a GAN with crack-patch
supervision and an asymmetric U-Net to resolve imbalance and ‘all
black’ issues. Pei et al. [82] synthesized cracks with a variational
autoencoder-deep convolutional GAN hybrid, encoding real cracks into
latent variables and sampling them for realistic synthesis. Ma et al.
[83] produced cracks using a GAN with a generator creating images
and a discriminator refining them for high-quality data. Xu et al. [84]
created cracks by pasting textures or placing 3D crack models on dam
surfaces for realistic scenes with auto-labels. Zhang et al. [85] synthesized cracks using an improved Deep Convolutional GAN (DCGAN)
with larger kernels, extra layers, and noise to produce sharp, highresolution images. Eliseev [86] produced cracks with random walk,
Rapidly exploring Random Tree (RRTs), and L-system graphs with
composition and post-processing, where distorted straight edges of their
graphs produced discontinuous cracks. Furthermore, style transfer produced random, unnatural, and unrealistic patterns due to the blending,
composition, and post-processing techniques employed.
Zhong et al. [87] synthesized cracks via a CycleGAN translator that
converts pavement backgrounds into crack images while preserving
features. Shim [59] created cracks with a cGAN using label images
as input to synthesize cracks validated by adversarial learning. Zhang
et al. [41] produced cracks using a diffusion model with Atten-U-Net,
denoising iteratively guided by crack masks for controllable images.
Song et al. [88] generated cracks with an encoder-DCGAN, balancing
adversarial, reconstruction, and encoding losses for realistic results.
Han et al. [89] synthesized cracks with a multi-stage GAN, refining
resolution and details using sequential Wasserstein GAN stages. Zhang
et al. [90] created cracks with a pretrained DCGAN mapping sparse
latent vectors to high-dimensional, diverse crack images.
Shim [91] produced cracks with GAN-based semantic region
-adaptive normalization, translating labels into concrete textures while
preserving shapes. Amo-Boateng and Adu-Gyamfi [92] synthesized
cracks using a conditional GAN trained on pavement data to output
realistic, pixel-level, color-coded crack masks. Hu et al. [93] created
cracks with a BIM-based virtual model embedding real crack features into parametric slabs under realistic rendering. Yao et al. [43]
generated cracks in two steps: DDPM creates small images, then the
shifted windows transformer super-resolution enhances detail. Shim
[94] produced cracks using fine-tuned Stable Diffusion inpainting
guided by masks and text to embed cracks into surfaces. Shahrestani
et al. [95] synthesized cracks with a conditional Wasserstein GAN-GP,
producing diverse crack types while mitigating instability. Shao et al.
[96] created cracks using a text-to-image rectified flow model guided
by GPT-4–engineered prompts to synthesize diverse, realistic images.
Qin et al. [97] produced cracks using a denoising diffusion model that
progressively adds and removes noise to create realistic crack images
with diverse features and backgrounds. Zaheer et al. [98] introduced a
dual-phase framework combining an attention-guided diffusion model
for generating high-fidelity synthetic railway fastener images and a
novel segmentation model, FastenerSegNetV2, to address challenges
like data scarcity and imbalance in railway fastener inspection. Zaheer
et al. [99] proposed a three-phase deep learning framework for railway
fastener inspection under data scarcity. It employs an attention-guided
DCGAN for synthetic data generation, DnCNN for denoising, and a
convolutional autoencoder for semantic segmentation.
1.2. Research gap
Despite the significant progress in synthetic crack generation, several critical gaps remain unaddressed in the existing literature. Classical methods, including Brownian motion, Perlin noise, and Simplex
noise-based approaches, generate cracks that are predominantly linear,
repetitive, and insufficiently tortuous, failing to replicate the morphological complexity of real-world cracks on concrete and pavement
surfaces. Deep learning-based generative approaches, such as GANs,
VAEs, DDPMs, and LDMs, while capable of producing visually realistic
crack images, are fundamentally constrained by their dependence on
large, carefully curated, and pixel-level annotated training datasets,
the very bottleneck they are intended to mitigate. Furthermore, the
generated outputs of such models are inherently bound to the distribution of their training data, limiting crack variety, uniqueness, and
generalization across diverse crack types. Notably, none of the existing methods provides a unified, annotation-free framework capable of
systematically generating the full spectrum of crack types such as transverse, longitudinal, shear, branched, multi-branched, and fatigue, with
controllable tortuosity, width, and morphological variability at scale.
To address these limitations, this work introduces a graph-based synthetic crack generation framework that leverages Dijkstra’s path tracing
and elastic deformation to produce a large-scale, diverse, and fully
annotation-free dataset of 960,731 unique synthetic cracks, serving as
a scalable supplement to manually curated datasets for training crack
segmentation models. Table 1 presents a comprehensive comparison
of the proposed method against key prior synthetic crack generation
approaches across dimensions of input requirements, output type and
Automation in Construction 190 (2026) 107122
4

P. Manjunatha et al.
Table 1
Comparative summary of synthetic crack generation methods.
MethodInput requiredOutput type &
realism
Crack typesAnnot. req.Tort. controlScalab.Limitation

Jahanshahi et al.
[74]
Real crack imagesGrayscale binary
masks
(non-photorealistic)
Thin,
single-stranded
YesNoneLimitedRelies on pre-existing
annotated cracks; no novel
morphology generated

Mukai et al. [75]Simulation
parameters
Binary masks
(non-photorealistic)
Trans., Long.NoLowModerateSharp, unrealistic
boundaries; physically
implausible crack edges

Lee et al. [76]Random noiseBinary masks
(non-photorealistic)
Trans., Long., ShearNoLowModeratePaths straighter than real
cracks; Brownian
parameters difficult to tune

Kanaeva and
Ivanova [77]
Public crack
datasets + road
scene images
Color composite
images (moderate
realism; real road
background +
overlaid crack
mask)
Trans., Long., ShearYesNoneDataset-boundNo new morphologies
synthesized; overlays
existing masks with
scaling/rotation only

Gong and Wang
[78]
Perlin noise
parameters
Color pavement
images
(low–moderate
realism; Perlin noise
background)
Trans., Long., Block,
Random
NoLowModerateCracks appear straight and
lack tortuosity; no
branched or fatigue types

Rill-García et al.
[80]
1D Perlin noise +
background
parameters
Color images with
masks (moderate
realism; Perlin noise
background)
Trans., Long.NoLowModerateRepetitive, linear,
minimally tortuous; limited
crack type variety

Zhai et al. [79]Simplex noiseBinary masks +
texture composites
(low–moderate
realism)
Fatigue (steel)NoLowModerateRequires additional
graphics module for
texture; indirect crack
shapes

Eliseev [86]RRT + L-system
graphs + style
transfer
Color images with
masks (moderate
realism; style
transfer
post-processing)
Trans., Long., Br.NoModerateModerateDistorted straight edges
produce discontinuous
cracks; uncontrolled crack
morphology; unnatural
style-transfer patterns

Mould [64]Weighted Voronoi
graph + noise image
Binary masks
(non-photorealistic)
Fatigue/block
(Voronoi-type)
NoModerateModerateTortuosity governed by
edge weight only;
non-uniform fracture
patterns without careful
tuning

GAN-based [59,81–
83,85,87,92,95]
Large annotated
crack datasets
RGB/grayscale
images (high
realism;
photorealistic)
Varies by training
data
YesNoneDataset-boundRequire large curated
datasets; outputs
constrained to training
distribution; mode collapse
risk

Diffusion-based
[41,43,97,98]
Annotated datasets
+ masks or text
prompts
RGB/grayscale
images (high
realism;
photorealistic)
Varies by training
data
YesNoneDataset-boundRequire large annotated
datasets; high
computational cost;
distribution-bound outputs

ProposedRandom noise
image (uniform/
Gaussian) and
graphrepresentation
Binary crack
masks (nonphotorealistic;
geometrically
realistic)
Trans., Long.,
Shear, Br.,
Multi-Br., Fatigue
NoHighHighBinary output only;
photorealistic texture
requires downstream
GAN/diffusion
integration

Note. Annotation refers to human pixel-level labeling required as input to the generation process. Scalability reflects whether output volume is bounded by a source dataset or can
be generated freely. Trans. = Transverse, Long. = Longitudinal, Br. = Branched, Multi-Br. = Multi-branched.
realism, crack type coverage, annotation dependency, tortuosity control, and scalability. The proposed graph-based framework is the only
method that simultaneously covers all six crack types while controlling
morphology, requires no human annotation, and is scalable to any
degree, while its binary output can be readily integrated with GAN or
diffusion-based pipelines for photorealistic synthesis, as demonstrated
in Fig. 14.
While graph traversal, random walks, RRTs, and Voronoi diagrams
have appeared individually in prior crack-generation literature, no
existing method integrates these primitives within a unified, dualscale architectural framework that decouples global crack topology
from local crack morphology. Syncrack [80] generates paths using
two-dimensional Perlin noise, whose band-limited spectral structure
fundamentally restricts tortuosity to smooth, low-frequency deviations
and confines the method to transverse and longitudinal types, with
no mechanism for branching or network topologies. Brownian motionbased methods [76] impose no spatial constraint between prescribed
source and target nodes, produce uncorrelated step-wise fluctuations
that are erratic rather than tortuous, and offer no principled parameterto-morphology relationship, making them unsuitable for generating the
six crack types with controlled global orientation. Eliseev’s random
walk, RRT, and L-system approach [86] renders graph edges as straight
line segments between nodes, so that crack continuity and tortuosity
Automation in Construction 190 (2026) 107122
5

P. Manjunatha et al.
within each edge are absent at the sub-edge level; the resulting discontinuities are masked by style transfer post-processing, which introduces
uncontrolled, unnatural texture patterns with no geometric awareness
of the underlying skeleton.
The proposed framework resolves these limitations through three
algorithmically distinct contributions. First, a dual-scale representation is introduced in which a macro-scale graph skeleton, constructed
via single-edge, RRT, RRT*, or Voronoi tessellation, defines crack
type and global orientation, while Dijkstra’s path traversal is applied
independently on each individual graph edge at the pixel level to
generate a continuous, energy-driven tortuous strand, ensuring morphological coherence across the entire crack without relying on postprocessing or style transfer. Second, a longest-path variant on a directed
acyclic six-node graph is employed exclusively for single-stranded
crack types, producing maximally tortuous strands between prescribed
boundary nodes. This is a capability that neither noise-based methods
nor random-walk approaches can replicate by construction. Third, the
framework is the only annotation-free method that simultaneously covers all six physically meaningful crack types (transverse, longitudinal,
shear, branched, multi-branched, and fatigue) within a single pipeline,
as confirmed by Table 1, where every prior classical method covers at
most three types, and does so with high and independently controllable
tortuosity, width, and edge morphology.
1.3. Contributions
The primary contributions of this article are fourfold and outlined
as follows:
1.Synthetic crack generation pipeline: A synthetic crack generation pipeline is introduced, built upon a graph-based representation of cracks, where Dijkstra’s path tracing captures crack tortuosity, and elastic deformation is applied to enhance variability.
This pipeline is designed to substitute or supplement crack
datasets for supervised machine learning applications. It is capable of generating multiple categories of real-world cracks, including transverse, longitudinal, shear, branched,
multi-branched, and fatigue or block cracks, with variations in
area, length, thickness, and tortuosity, achieving an average
computational time of 1.5101 s for synthetic cracks generation.
Importantly, the approach’s value lies in a controllable generation framework that augments human-annotated data with
a large open dataset, thereby reducing both financial costs
(typically expert/professional annotators charge US $0.25–5 per
image, depending on annotation complexity) and the laborintensive efforts required to curate training datasets for machine
learning models.
2.Feature and statistical validation: This study conducts an
extensive analysis of morphological, graph topological, width,
and contour features of both real-world and synthetic cracks to
validate the fidelity of the generated data. Complementary statistical comparison metrics further confirm the close resemblance
between synthetic and real cracks.
3.Large-scale synthetic dataset release: A large-scale dataset of
960,731 unique synthetic cracks generated with this method will
be publicly released at the time of publication. This dataset and
the accompanying generation module can significantly enhance
deep learning pipelines by augmenting limited crack datasets
with diverse samples on the fly, thereby improving their effectiveness for training deep learning and generative AI models. In
particular, the generated data supports unpaired image-to-image
translation and enables semantic or mask-level synthesis within
GAN or DDPM/LDM-based frameworks.
4.Real-world diverse dataset release: A new real-world dataset,
termed Graph Synthetic Cracks (GSC), is introduced, comprising
687 crack images primarily web-harvested, manually collected,
and semantically labeled. The dataset enriches almost all of the
existing benchmark datasets (those predominantly contain transverse, longitudinal, and shear cracks, along with some branched
and fatigue cracks) by emphasizing branched, multi-branched,
and fatigue cracks with wider variations in contrast, texture, and
morphology. The public release of the GSC dataset will be made
during the publication, providing a valuable resource for evaluating crack segmentation algorithms across diverse geometric
and photometric conditions.
1.4. Scope
Section 2 describes the methodology, covering synthetic crack generation, geometric transformation, elastic deformation, and supervised
machine learning in distinct subsections. Section 3 details dataset
preparation, experimental results, feature analysis of both real-world
and synthetic datasets, semantic segmentation method comparisons on
various test cases, and discussion. Finally, Section 4 concludes the
article and discusses limitations. Additionally, offers suggestions for
future research.
